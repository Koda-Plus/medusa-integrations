/**
 * EMPIK ORDERS, BOTH WAYS.
 *
 *   read     `runEmpikOrderRead`: every order changed since the last read
 *            (`GET /api/orders` by update date, with an overlap) into
 *            `empik_order`, without personal data.
 *   accept   `runEmpikAcceptance` (acceptance writer): an order whose every
 *            line the store has is accepted; anything else waits for a
 *            person. Nothing is ever refused by the plugin.
 *   import   `runEmpikImport` (orders writer): every order Empik wants
 *            shipped is claimed (one SQL statement), read again from Empik
 *            (the address lives only in the Medusa order) and created in
 *            Medusa. A cancellation on Empik cancels the Medusa order when
 *            nothing was fulfilled.
 *   writes   `runEmpikWrites` (orderStatus writer): the parcel number, then
 *            "shipped", or the cancellation made in the store.
 *   returns  `runEmpikReturns`: read only, shown to a person.
 *
 * Each part runs on its own: a failing import never keeps Empik from
 * hearing about shipments.
 */

import { randomUUID } from "node:crypto"
import type { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import { CURRENCY, INVOICE_TYPE, LIMITS } from "../../modules/empik/lib/constants"
import type { OrderRunResult } from "../../modules/empik/lib/contract"
import { EmpikApiError, seg, type EmpikClient } from "../../modules/empik/lib/empik-client"
import { claimImport, finishImport, mergeWrites, recordDraft, releaseStale } from "../../modules/empik/lib/import-claim"
import {
  ACCEPTANCE_STATE,
  DEAD_STATES,
  IMPORT_LEASE_MS,
  IMPORT_MAX_ATTEMPTS,
  OPEN_RETURN_STATES,
  READY_STATE,
  SHIPPED_STATES,
  acceptBody,
  acceptDecision,
  afterWrite,
  afterWriteFailure,
  cancelDecision,
  carrierOf,
  demandOf,
  firstState,
  fullyShipped,
  importDecision,
  invoiceError,
  invoiceForm,
  invoiceName,
  isPaid,
  mergeReturn,
  nextAttemptAt,
  nextWrite,
  parseOrder,
  parseReturn,
  rowOf,
  toMedusaOrder,
  shrunkLines,
  takenUnits,
  trackingOf,
  writeAgainst,
  writesPatch,
  type EmpikOrder,
  type EmpikShipment,
  type EmpikWrites,
  type ImportRow,
  type StoredLine,
  type StoredReturn,
} from "../../modules/empik/lib/order-input"
import { readCursor, writeCursor } from "../../modules/empik/lib/run-lease"
import { markCatalogChanged } from "../../modules/empik/lib/schedule"
import { accountOf, empikClient, empikSvc, orderScope, type EmpikServiceLike, type Row } from "../../modules/empik/lib/store"
import type { WriteOutcome } from "../../modules/empik/lib/writers"
import { CatalogError, resolveRegion, resolveSalesChannel, variantsBySku } from "./catalog"
import { cancelEmpikOrder, completeEmpikOrder, createEmpikDraft, orderHead, orderStatuses } from "./medusa-order"
import { chunks, errorText, queryOf, sqlOf, withRun, type Scope } from "./runtime"
import { WriterSession, effectiveWriters, outcomeOfError } from "./writers"

export const ORDERS_RUN = "orders-run"
export const RETURNS_RUN = "returns"
export const ORDER_FIELDS = ["id", "empik_order_id", "state", "empik_state", "total", "items", "lines", "delivery", "returns", "medusa_order_id", "problems", "last_error", "attempts", "import_next_at", "imported_at", "ordered_at", "ship_by", "empik_updated_at", "empik_writes", "writes_due", "cancel_handled_at", "demo", "updated_at"]
/** Orders handled per run: the rest waits 5 minutes. */
const IMPORTS_PER_RUN = 20
const ACCEPTS_PER_RUN = 100
const WRITES_PER_RUN = 50
/** The first read goes this far back. */
const FIRST_READ_MS = 30 * 86_400_000
/** Read again around the cursor: an order changed while the last read ran is not missed. */
const OVERLAP_MS = 10 * 60_000
const RETURNS_EVERY_MS = 15 * 60_000

/* MedusaError types that belong to one order (its data, its stock, its state); any other error counts against the writer. */
const ORDER_ERROR_TYPES = new Set(["not_found", "invalid_data", "invalid_argument", "not_allowed", "duplicate_error", "conflict", "payment_authorization_error"])

function importOutcome(err: unknown): WriteOutcome {
  if (err instanceof EmpikApiError) return outcomeOfError(err)
  const message = errorText(err)
  if (err instanceof CatalogError) return { kind: "systemic", message }
  const type = err && typeof err === "object" ? (err as { type?: unknown }).type : undefined
  if (typeof type === "string" && ORDER_ERROR_TYPES.has(type)) return { kind: "item", message }
  return { kind: "systemic", message }
}

function asImportRow(r: Row): ImportRow {
  return {
    id: r.id,
    empik_order_id: String(r.empik_order_id),
    state: (typeof r.state === "string" ? r.state : "new") as ImportRow["state"],
    empik_state: typeof r.empik_state === "string" ? r.empik_state : null,
    demo: r.demo === true,
    medusa_order_id: typeof r.medusa_order_id === "string" ? r.medusa_order_id : null,
    attempts: Number(r.attempts) || 0,
    import_next_at: (r.import_next_at as Date | string | null) ?? null,
    lines: Array.isArray(r.lines) ? (r.lines as StoredLine[]) : null,
    delivery: (r.delivery as ImportRow["delivery"]) ?? null,
    empik_writes: (r.empik_writes as EmpikWrites | null) ?? null,
  }
}

/* ---- read --------------------------------------------------------------- */

/** Orders by id, read from Empik now (at most 100 at once). */
async function freshOrders(client: EmpikClient, ids: readonly string[]): Promise<Map<string, EmpikOrder>> {
  const out = new Map<string, EmpikOrder>()
  for (const part of chunks([...new Set(ids)], LIMITS.page)) {
    const body = await client.read<{ orders?: unknown[] } | null>("/api/orders", { order_ids: part.join(","), max: LIMITS.page })
    for (const raw of body?.orders ?? []) {
      const order = parseOrder(raw)
      if (order) out.set(order.id, order)
    }
  }
  return out
}

/** Writes one order into `empik_order`. A row that is not imported yet also follows Empik: cancelled there, left out here. */
async function storeOrder(scope: Scope, svc: EmpikServiceLike, order: EmpikOrder, firstRead: boolean): Promise<void> {
  const { demo, ...rest } = svc.getOptions()
  const data: Record<string, unknown> = { ...rowOf(order), account: accountOf({ demo, ...rest }) }
  const find = async () => (await svc.listEmpikOrders({ empik_order_id: order.id }, { take: 1, select: ORDER_FIELDS }))[0] as Row | undefined
  let row = await find()
  if (!row) {
    const first = firstState(order.state, firstRead)
    try {
      await svc.createEmpikOrders([{ ...data, demo, state: first.state, problems: first.problem ? [first.problem] : null }])
      return
    } catch (err) {
      /* Created by another process meanwhile (the Empik id is unique). */
      row = await find()
      if (!row) throw err
    }
  }
  const patch: Record<string, unknown> = { ...data }
  const open = row.state === "new" || row.state === "held" || row.state === "failed"
  if (open && !row.medusa_order_id) {
    const confirmed = (row.empik_writes as EmpikWrites | null)?.import_confirmed === true
    const next = firstState(order.state, false)
    if (next.state === "ignored") Object.assign(patch, { state: "ignored", problems: null, last_error: null })
    else if (row.state === "new" && next.state === "held" && !confirmed) Object.assign(patch, { state: "held", problems: [next.problem] })
    /* The questions of the acceptance end with it. */
    else if (row.state === "new" && order.state !== ACCEPTANCE_STATE && Array.isArray(row.problems)) patch.problems = null
  }
  await svc.updateEmpikOrders([{ id: row.id, ...patch }])
  /* Empik took a part of an order back that the store already has: the parcel must not go out whole. */
  const less = row.medusa_order_id && !DEAD_STATES.includes(order.state ?? "") && !SHIPPED_STATES.includes(order.state ?? "") ? shrunkLines(Array.isArray(row.lines) ? (row.lines as StoredLine[]) : null, data.lines as StoredLine[]) : null
  if (less) await mergeWrites(sqlOf(scope), row.id, { attention: `Empik cancelled a part of this order (${less}): change the Medusa order before you ship it.` })
}

export async function runEmpikOrderRead(scope: Scope, client: EmpikClient, svc: EmpikServiceLike, now: number): Promise<number> {
  const o = svc.getOptions()
  const sql = sqlOf(scope)
  const account = accountOf(o)
  const cursor = await readCursor(sql, ORDERS_RUN, account)
  const firstRead = cursor === null
  const from = firstRead ? now - FIRST_READ_MS : Date.parse(cursor) - OVERLAP_MS
  let read = 0
  for (let offset = 0; offset < 100_000; offset += LIMITS.page) {
    const body = await client.read<{ orders?: unknown; total_count?: unknown } | null>("/api/orders", { start_update_date: new Date(from).toISOString(), max: LIMITS.page, offset })
    if (!body || !Array.isArray(body.orders)) throw new EmpikApiError(200, "Empik GET /api/orders: the answer holds no orders", false)
    for (const raw of body.orders) {
      const order = parseOrder(raw)
      if (!order) continue
      await storeOrder(scope, svc, order, firstRead && !o.demo)
      read++
    }
    if (body.orders.length < LIMITS.page) break
  }
  /* Only after every row is written: a crash before this reads the same orders again. */
  await writeCursor(sql, ORDERS_RUN, account, new Date(now).toISOString())
  return read
}

/* ---- acceptance --------------------------------------------------------- */

export async function runEmpikAcceptance(scope: Scope, client: EmpikClient, svc: EmpikServiceLike, session: WriterSession): Promise<{ accepted: number; waiting: number }> {
  const o = svc.getOptions()
  const sql = sqlOf(scope)
  const query = queryOf(scope)
  const open = await svc.listEmpikOrders({ ...orderScope(o), ...takenUnits() }, { take: null, select: ORDER_FIELDS, order: { ordered_at: "ASC" } })
  const rows = open.map(asImportRow)
  const todo = rows.filter((r) => r.empik_state === ACCEPTANCE_STATE && r.state === "new").slice(0, ACCEPTS_PER_RUN)
  if (todo.length === 0) return { accepted: 0, waiting: 0 }
  const fresh = await freshOrders(client, todo.map((r) => r.empik_order_id))
  const stock = await variantsBySku(query, rows.flatMap((r) => r.lines ?? []).map((l) => l.sku).filter((s): s is string => Boolean(s)), await resolveSalesChannel(query, o))
  const free = new Map([...stock].map(([sku, s]) => [sku, s.available]))
  const take = (lines: StoredLine[] | null) => {
    for (const [sku, n] of demandOf([{ lines }])) {
      const have = free.get(sku)
      if (typeof have === "number") free.set(sku, have - n)
    }
  }
  /* Accepted before, not in Medusa yet: those units are gone. */
  for (const r of rows) if (r.empik_state !== ACCEPTANCE_STATE) take(r.lines)
  let accepted = 0
  let waiting = 0
  for (const row of todo) {
    if (session.tripped) break
    const order = fresh.get(row.empik_order_id)
    if (!order) continue
    if (order.state !== ACCEPTANCE_STATE) {
      await storeOrder(scope, svc, order, false)
      take(row.lines)
      continue
    }
    const lines = rowOf(order).lines as StoredLine[]
    const decision = acceptDecision(lines, free, row.empik_writes?.accept_forced === true)
    if (decision.kind === "ask") {
      waiting++
      await svc.updateEmpikOrders([{ id: row.id, problems: [decision.problem] }])
      continue
    }
    try {
      await client.write("acceptance", "PUT", `/api/orders/${seg(order.id)}/accept`, acceptBody(order.lines))
    } catch (err) {
      /* Decided already, here or in the panel: the next read says how. */
      if (!(err instanceof EmpikApiError && err.code === "ORDER_INVALID_STATE")) {
        const outcome = outcomeOfError(err)
        await session.record(outcome)
        await svc.updateEmpikOrders([{ id: row.id, last_error: errorText(err) }])
        continue
      }
    }
    accepted++
    take(lines)
    await session.record({ kind: "ok" })
    await svc.updateEmpikOrders([{ id: row.id, problems: null, last_error: null }])
    await mergeWrites(sql, row.id, { accepted_at: new Date().toISOString() })
  }
  return { accepted, waiting }
}

/* ---- import ------------------------------------------------------------- */

export async function runEmpikImport(scope: Scope, client: EmpikClient, svc: EmpikServiceLike, session: WriterSession, now: number): Promise<{ imported: number; failed: number; held: number; released: number }> {
  const o = svc.getOptions()
  const sql = sqlOf(scope)
  const container = scope as MedusaContainer
  let imported = 0
  let failed = 0
  let held = 0
  const released = await releaseStale(sql, new Date(now))
  const ready$ = await svc.listEmpikOrders({ ...orderScope(o), state: "new", medusa_order_id: null, empik_state: [READY_STATE, ...SHIPPED_STATES] }, { take: IMPORTS_PER_RUN, select: ORDER_FIELDS, order: { ordered_at: "ASC" } })
  /* Only the retries that are due: rows still in backoff never crowd out one whose draft waits to be finished (no next time). */
  const retries = await svc.listEmpikOrders(
    { ...orderScope(o), state: "failed", attempts: { $lt: IMPORT_MAX_ATTEMPTS }, $or: [{ import_next_at: null }, { import_next_at: { $lte: new Date(now) } }] },
    { take: IMPORTS_PER_RUN, select: ORDER_FIELDS, order: { import_next_at: "ASC" } },
  )
  const ready = [...retries, ...ready$].map(asImportRow).filter((r) => importDecision(r, { demo: o.demo, now }).kind === "import").slice(0, IMPORTS_PER_RUN)
  let place: { regionId: string; salesChannelId: string } | null = null
  for (const row of ready) {
    if (session.tripped) break
    const token = randomUUID()
    if (!(await claimImport(sql, row.id, { token, leaseUntil: new Date(Date.now() + IMPORT_LEASE_MS), now: new Date(now), maxAttempts: IMPORT_MAX_ATTEMPTS }))) continue
    const attempts = row.attempts + 1
    /* A draft this attempt created whose id is not on the row yet: a retry would create a second one. */
    let unrecorded: string | null = null
    const hold = async (problem: string | null, error: string) => {
      await finishImport(sql, row.id, token, { status: "held", error })
      if (problem) await svc.updateEmpikOrders([{ id: row.id, problems: [problem] }])
      held += 1
    }
    try {
      /* The order read again now: its state may have changed, and the address is never stored by the plugin. */
      const order = (await freshOrders(client, [row.empik_order_id])).get(row.empik_order_id)
      if (!order) throw new EmpikApiError(404, `Empik GET /api/orders: order ${row.empik_order_id} is not in the answer`, false)
      await svc.updateEmpikOrders([{ id: row.id, ...rowOf(order) }])
      let medusaId = row.medusa_order_id
      let email = order.email
      if (!medusaId) {
        const query = queryOf(scope)
        place ??= { regionId: await resolveRegion(query, o), salesChannelId: await resolveSalesChannel(query, o) }
        const stock = await variantsBySku(query, order.lines.map((l) => l.sku).filter((s): s is string => Boolean(s)), place.salesChannelId)
        const built = toMedusaOrder(order, { ...place, currency: CURRENCY, shippingOptionId: o.orders.shippingOptionId, variants: new Map([...stock].map(([sku, s]) => [sku, s.variantId])), demo: o.demo })
        if (!built.ok) {
          if (built.problem === "not_ready") {
            /* Cancelled before the import: nothing to import, nothing to hold. */
            await finishImport(sql, row.id, token, { status: "held", error: `Not imported: the order is ${order.state ?? "unknown"} on Empik.` })
            await svc.updateEmpikOrders([{ id: row.id, state: DEAD_STATES.includes(order.state ?? "") ? "ignored" : "new", problems: null, last_error: null }])
          } else await hold(built.problem, `Not imported: ${built.problem}.`)
          continue
        }
        email = built.email
        medusaId = await createEmpikDraft(container, built.order)
        unrecorded = medusaId
        if (!(await recordDraft(sql, row.id, medusaId))) {
          unrecorded = null
          svc.getLogger().warn(`[empik] Order ${row.empik_order_id}: draft ${medusaId} created, but the row already names another Medusa order. Held.`)
          await hold(null, `A second Medusa draft (${medusaId}) was created for this Empik order: keep one, delete the other, then retry.`)
          continue
        }
        unrecorded = null
        if (Math.abs(built.total - order.total) >= 0.02) {
          await mergeWrites(sql, row.id, { attention: `The Medusa order adds up to ${built.total.toFixed(2)}, Empik says ${order.total.toFixed(2)}: compare them.` })
        }
      } else if (DEAD_STATES.includes(order.state ?? "") && (await orderHead(container, medusaId))?.status === "draft") {
        /* A draft from an earlier attempt, but Empik no longer sells it: placing it would tell the ERP about an order that is gone. One placed already is imported here and cancelled right after. */
        await hold("not_ready", `Medusa draft ${medusaId} exists, but the order is ${order.state ?? "unknown"} on Empik: delete the draft.`)
        continue
      }
      await completeEmpikOrder(container, medusaId, { email, paid: !o.demo && isPaid(order), demo: o.demo })
      if (await finishImport(sql, row.id, token, { status: "imported", importedAt: new Date() })) {
        imported += 1
        await svc.updateEmpikOrders([{ id: row.id, problems: null }])
        await session.record({ kind: "ok" })
      } else {
        svc.getLogger().warn(`[empik] Order ${row.empik_order_id}: Medusa order ${medusaId} completed after the claim ran out; the next run checks it.`)
      }
    } catch (err) {
      const outcome = importOutcome(err)
      const message = outcome.kind === "ok" ? "" : outcome.message
      if (unrecorded) {
        await finishImport(sql, row.id, token, { status: "held", error: `Medusa draft ${unrecorded} exists, but its id could not be saved on this row (${message}). Check it, then retry or delete it.` }).catch(() => undefined)
        svc.getLogger().error(`[empik] Order ${row.empik_order_id}: draft ${unrecorded} created but not recorded: ${message}`)
        held += 1
      } else {
        await finishImport(sql, row.id, token, { status: "failed", error: message, nextAt: nextAttemptAt(attempts, Date.now()) })
        failed += 1
      }
      await session.record(outcome)
    }
  }
  return { imported, failed, held, released }
}

/** Imported orders Empik now reports cancelled or refused, not dealt with yet. */
export async function cancelFromEmpik(scope: Scope, svc: EmpikServiceLike): Promise<number> {
  const o = svc.getOptions()
  const sql = sqlOf(scope)
  const rows = (await svc.listEmpikOrders({ ...orderScope(o), state: "imported", empik_state: [...DEAD_STATES], cancel_handled_at: null }, { take: 100, select: ORDER_FIELDS, order: { updated_at: "ASC" } })).map(asImportRow)
  const todo = rows.filter((r) => r.medusa_order_id)
  if (todo.length === 0) return 0
  const statuses = await orderStatuses(queryOf(scope), todo.map((r) => String(r.medusa_order_id)))
  let done = 0
  for (const r of todo) {
    const decision = cancelDecision(r.empik_state, statuses.get(String(r.medusa_order_id)) ?? null)
    const now = new Date()
    if (decision.kind === "none") continue
    if (decision.kind === "attention") {
      await mergeWrites(sql, r.id, { attention: decision.reason }, { cancelHandled: now })
      continue
    }
    try {
      if (decision.kind === "cancel") await cancelEmpikOrder(scope as MedusaContainer, String(r.medusa_order_id), o.demo)
      await mergeWrites(sql, r.id, { canceled_by_empik_at: now.toISOString() }, { cancelHandled: now, due: false })
      done += decision.kind === "cancel" ? 1 : 0
    } catch (err) {
      await mergeWrites(sql, r.id, { attention: `Cancelled on Empik, but Medusa refused to cancel the order: ${errorText(err)}` }, { cancelHandled: now })
    }
  }
  return done
}

/* ---- writes to Empik ----------------------------------------------------- */

const NO_TRACKING = "Shipped in Medusa without a parcel number. Empik needs one: add the label to the fulfillment, or enter it in the Empik panel."

export async function runEmpikWrites(scope: Scope, client: EmpikClient, svc: EmpikServiceLike, session: WriterSession): Promise<{ sent: number; failed: number }> {
  const o = svc.getOptions()
  const sql = sqlOf(scope)
  const rows = await svc.listEmpikOrders({ ...orderScope(o), writes_due: true, state: "imported" }, { take: WRITES_PER_RUN, select: ORDER_FIELDS, order: { updated_at: "ASC" } })
  const waiting = rows.filter((r) => nextWrite(asImportRow(r)) !== null)
  for (const r of rows) if (!waiting.includes(r)) await mergeWrites(sql, r.id, {}, { due: false, readAt: r.updated_at ? new Date(r.updated_at) : null })
  if (waiting.length === 0) return { sent: 0, failed: 0 }
  /* Where each order stands on Empik now: a write whose answer was lost, or done by hand in the panel, is not sent twice. */
  const fresh = await freshOrders(client, waiting.map((r) => String(r.empik_order_id)))
  let sent = 0
  let failed = 0
  for (const raw of waiting) {
    if (session.tripped) break
    const readAt = raw.updated_at ? new Date(raw.updated_at) : null
    let row = asImportRow(raw)
    const empikState = fresh.get(row.empik_order_id)?.state ?? row.empik_state
    const path = `/api/orders/${seg(row.empik_order_id)}`
    /* At most the parcel number found late, the number sent, "shipped", and the end. */
    for (let step = 0; step < 4; step++) {
      let w = nextWrite(row)
      if (!w) {
        await mergeWrites(sql, row.id, {}, { due: false, readAt })
        break
      }
      const at = new Date().toISOString()
      const settle = async (writes: EmpikWrites, flags: { due?: boolean } = {}) => {
        await mergeWrites(sql, row.id, writesPatch(row.empik_writes, writes), flags)
        row = { ...row, empik_writes: writes }
      }
      const against = writeAgainst(w.kind === "cancel" ? "cancel" : "ship", empikState)
      if (against === "done") {
        const closed = w.kind === "cancel" ? afterWrite(row.empik_writes, "cancel", at) : afterWrite(afterWrite(row.empik_writes, "tracking", at), "ship", at)
        await settle(closed)
        continue
      }
      if (against === "impossible") {
        const note = w.kind === "cancel" ? "Cancelled in Medusa after Empik marked the order shipped: handle it in the Empik panel." : `Shipped in Medusa, but the order is ${empikState ?? "closed"} on Empik: handle the return by hand.`
        await settle({ ...(row.empik_writes ?? {}), attention: note }, { due: false })
        break
      }
      if (w.kind === "no_tracking") {
        const late = await shipmentOf(scope, svc, String(row.medusa_order_id), row.delivery?.code ?? null)
        if (!late?.tracking) {
          await settle({ ...(row.empik_writes ?? {}), attention: NO_TRACKING }, { due: true })
          break
        }
        await settle({ ...(row.empik_writes ?? {}), shipment: late, attention: null })
        w = nextWrite(row)
        if (!w || w.kind === "no_tracking") break
      }
      try {
        if (w.kind === "tracking") await client.write("orderStatus", "PUT", `${path}/tracking`, w.body)
        else await client.write("orderStatus", "PUT", `${path}/${w.kind}`)
        await settle(afterWrite(row.empik_writes, w.kind, at))
        sent += 1
        await session.record({ kind: "ok" })
      } catch (err) {
        const outcome = outcomeOfError(err)
        await settle(afterWriteFailure(row.empik_writes, outcome.kind === "ok" ? "" : outcome.message, at, outcome.kind === "item"))
        failed += 1
        await session.record(outcome)
        break
      }
    }
  }
  return { sent, failed }
}

/* ---- returns --------------------------------------------------------------- */

/** Returns changed since the last read, noted on their orders. Empik asks for at most one read every 5 minutes. */
export async function runEmpikReturns(scope: Scope, client: EmpikClient, svc: EmpikServiceLike, now: number): Promise<number> {
  const o = svc.getOptions()
  const sql = sqlOf(scope)
  const account = accountOf(o)
  const cursor = await readCursor(sql, RETURNS_RUN, account)
  const last = cursor ? Date.parse(cursor) : null
  if (last !== null && now - last < RETURNS_EVERY_MS - 60_000) return 0
  let token: string | null = null
  let noted = 0
  for (let page = 0; page < 100; page++) {
    const body: { data?: unknown; next_page_token?: unknown } | null = await client.read("/api/returns", {
      return_last_updated_from: new Date(last === null ? now - FIRST_READ_MS : last - OVERLAP_MS).toISOString(),
      limit: LIMITS.page,
      page_token: token,
    })
    for (const raw of Array.isArray(body?.data) ? body.data : []) {
      const r = parseReturn(raw)
      if (!r) continue
      const [row] = await svc.listEmpikOrders({ ...orderScope(o), empik_order_id: r.orderId }, { take: 1, select: ["id", "returns"] })
      if (!row) continue
      const list = mergeReturn(Array.isArray(row.returns) ? (row.returns as StoredReturn[]) : null, r.entry)
      await svc.updateEmpikOrders([{ id: row.id, returns: list, return_open: list.some((x) => OPEN_RETURN_STATES.includes(x.state)) }])
      noted++
    }
    token = typeof body?.next_page_token === "string" && body.next_page_token ? body.next_page_token : null
    if (!token) break
  }
  await writeCursor(sql, RETURNS_RUN, account, new Date(now).toISOString())
  return noted
}

/* ---- the run ------------------------------------------------------------ */

export async function runEmpikOrders(scope: Scope, input: { trigger?: string; now?: number } = {}): Promise<OrderRunResult> {
  const out = await withRun(scope, ORDERS_RUN, async (): Promise<OrderRunResult> => {
    const started = input.now ?? Date.now()
    const clock = Date.now()
    const svc = empikSvc(scope)
    const o = svc.getOptions()
    const { rows, states } = await effectiveWriters(svc)
    const on = { acceptance: states.get("acceptance")?.effective === true, orders: states.get("orders")?.effective === true, orderStatus: states.get("orderStatus")?.effective === true }
    const client = empikClient(o, (["acceptance", "orders", "orderStatus"] as const).filter((k) => on[k]), svc.getLogger())
    if (!client) return { status: "failed", error: o.environmentRejected ? "blocked" : "missing_key" }
    const sessions = { acceptance: new WriterSession(svc, "acceptance", rows.get("acceptance")), orders: new WriterSession(svc, "orders", rows.get("orders")), orderStatus: new WriterSession(svc, "orderStatus", rows.get("orderStatus")) }
    const result: Extract<OrderRunResult, { status: "ran" }> = { status: "ran", demo: o.demo, read: 0, accepted: 0, imported: 0, failed: 0, held: 0, released: 0, canceled: 0, sent: 0, writeFailed: 0, returns: 0, writers: on, errors: [], duration_ms: 0 }
    const part = async (name: string, fn: () => Promise<void>): Promise<boolean> => {
      try {
        await fn()
        return true
      } catch (err) {
        result.errors.push(`${name}: ${errorText(err)}`)
        return false
      }
    }

    const read = await part("read", async () => {
      result.read = await runEmpikOrderRead(scope, client, svc, started)
    })
    /* Accepted and imported only from what was just read: an old row may be about an order that is gone. */
    if (read && on.acceptance) {
      await part("acceptance", async () => {
        result.accepted = (await runEmpikAcceptance(scope, client, svc, sessions.acceptance)).accepted
      })
    }
    if (read && on.orders) {
      await part("import", async () => {
        Object.assign(result, await runEmpikImport(scope, client, svc, sessions.orders, started))
        result.canceled = await cancelFromEmpik(scope, svc)
      })
    }
    if (on.orderStatus) {
      await part("writes", async () => {
        const w = await runEmpikWrites(scope, client, svc, sessions.orderStatus)
        result.sent = w.sent
        result.writeFailed = w.failed
      })
    }
    await part("returns", async () => {
      result.returns = await runEmpikReturns(scope, client, svc, started)
    })
    for (const s of Object.values(sessions)) await s.flush()
    /* Units sold on Empik leave the offers of the other channels, and the next quantity file counts them. */
    if (result.read > 0) markCatalogChanged()
    result.duration_ms = Date.now() - clock
    if (result.read + result.accepted + result.imported + result.failed + result.held + result.canceled + result.sent + result.writeFailed + result.returns > 0 || result.errors.length > 0) {
      svc.getLogger().info(`[empik] Orders (${input.trigger ?? "schedule"}): ${result.read} read, ${result.accepted} accepted, ${result.imported} imported, ${result.failed} failed, ${result.held} held, ${result.canceled} cancelled from Empik, ${result.sent} writes sent, ${result.returns} returns${result.errors.length ? `; errors: ${result.errors.join("; ")}` : ""}.`)
    }
    return result
  })
  return out ?? { status: "skipped", reason: "running" }
}

/* ---- events from Medusa ------------------------------------------------- */

/** The shipment of a Medusa order as Empik gets it, or null while a part of the order is still in the store. */
async function shipmentOf(scope: Scope, svc: EmpikServiceLike, medusaOrderId: string, shippingCode: string | null): Promise<EmpikShipment | null> {
  const query = queryOf(scope)
  const { data } = await query.graph({
    entity: "order",
    fields: ["id", "fulfillments.created_at", "fulfillments.canceled_at", "fulfillments.provider_id", "fulfillments.labels.tracking_number", "shipping_methods.name"],
    filters: { id: medusaOrderId },
  })
  type Fulfillment = { created_at?: string | null; canceled_at?: unknown; provider_id?: string | null; labels?: Array<{ tracking_number?: string | null } | null> | null }
  const order = (data as Array<{ fulfillments?: Array<Fulfillment | null> | null; shipping_methods?: Array<{ name?: string | null } | null> | null }>)[0]
  if (!order) return null
  const { data: withItems } = await query.graph({ entity: "order", fields: ["id", "items.id", "items.detail.quantity", "items.detail.shipped_quantity"], filters: { id: medusaOrderId } })
  const items = (withItems as Array<{ items?: Array<{ detail?: { quantity?: unknown; shipped_quantity?: unknown } | null } | null> | null }>)[0]?.items ?? []
  if (!fullyShipped(items)) return null
  const live = (order.fulfillments ?? []).filter((f): f is Fulfillment => Boolean(f) && !f?.canceled_at).sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
  const carrier = carrierOf({ providerId: live[0]?.provider_id ?? null, optionName: order.shipping_methods?.[0]?.name ?? null, shippingCode }, svc.getOptions().orders.carrierMap)
  return { tracking: trackingOf(live), carrier_code: carrier.code, carrier_name: carrier.name, queued_at: new Date().toISOString(), tracking_sent_at: null, sent_at: null }
}

/*
 * Both queues take a row in ANY state that names the Medusa order: between
 * placing the order and marking the row imported it is already live in the
 * store. The write goes once the row is imported.
 */

/** A shipment of an imported order: queued for Empik with its carrier and parcel number, once the whole order left. */
export async function queueShipment(scope: Scope, medusaOrderId: string): Promise<boolean> {
  const svc = empikSvc(scope)
  const [row] = await svc.listEmpikOrders({ medusa_order_id: medusaOrderId }, { take: 1, select: ORDER_FIELDS })
  if (!row) return false
  if ((row.empik_writes as EmpikWrites | null)?.shipment?.sent_at) return false
  const shipment = await shipmentOf(scope, svc, medusaOrderId, asImportRow(row).delivery?.code ?? null)
  if (!shipment) return false
  await mergeWrites(sqlOf(scope), row.id, { shipment }, { due: true })
  return true
}

/** The store cancelled an imported order: Empik hears it, unless Empik cancelled first. */
export async function queueCancel(scope: Scope, medusaOrderId: string): Promise<boolean> {
  const svc = empikSvc(scope)
  const [row] = await svc.listEmpikOrders({ medusa_order_id: medusaOrderId }, { take: 1, select: ORDER_FIELDS })
  if (!row) return false
  const writes = (row.empik_writes as EmpikWrites | null) ?? {}
  if (writes.canceled_by_empik_at || DEAD_STATES.includes(String(row.empik_state)) || writes.cancel) return false
  await mergeWrites(sqlOf(scope), row.id, { cancel: { queued_at: new Date().toISOString(), sent_at: null } }, { due: true })
  return true
}

/* ---- decisions and documents of a person --------------------------------- */

/** A person accepts an order the plugin asked about. It goes with the next order run, through the acceptance writer. */
export async function forceAccept(scope: Scope, rowId: string): Promise<void> {
  const svc = empikSvc(scope)
  const [row] = await svc.listEmpikOrders({ ...orderScope(svc.getOptions()), id: rowId }, { take: 1, select: ORDER_FIELDS })
  if (!row) throw new MedusaError(MedusaError.Types.NOT_FOUND, "No such Empik order.")
  if (row.empik_state !== ACCEPTANCE_STATE || row.state !== "new") throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This order does not wait for acceptance.")
  await mergeWrites(sqlOf(scope), row.id, { accept_forced: true })
}

/**
 * The invoice of an imported order, attached on Empik (documents writer).
 * Empik would keep a second file under the same name, so its list is read
 * first: a repeated call changes nothing.
 */
export async function sendInvoice(scope: Scope, input: { rowId?: string; medusaOrderId?: string; fileName: string; pdf: Uint8Array }): Promise<{ fileName: string; already: boolean }> {
  const svc = empikSvc(scope)
  const o = svc.getOptions()
  if (input.pdf.length === 0 || input.pdf.length > LIMITS.invoiceBytes) throw new MedusaError(MedusaError.Types.INVALID_DATA, "The invoice must be a PDF of up to 8 MB.")
  if (String.fromCharCode(...input.pdf.slice(0, 5)) !== "%PDF-") throw new MedusaError(MedusaError.Types.INVALID_DATA, "The file is not a PDF.")
  if (!input.rowId && !input.medusaOrderId) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Name the order.")
  const [row] = await svc.listEmpikOrders({ ...orderScope(o), state: "imported", ...(input.rowId ? { id: input.rowId } : { medusa_order_id: input.medusaOrderId }) }, { take: 1, select: ORDER_FIELDS })
  if (!row) throw new MedusaError(MedusaError.Types.NOT_FOUND, "No imported Empik order for this invoice.")
  const { rows, states } = await effectiveWriters(svc)
  const client = states.get("documents")?.effective ? empikClient(o, ["documents"], svc.getLogger()) : null
  if (!client) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "The documents writer is not armed.")
  const orderId = String(row.empik_order_id)
  const fileName = invoiceName(input.fileName)
  const note = async () => mergeWrites(sqlOf(scope), row.id, { invoice: { file_name: fileName, sent_at: new Date().toISOString() } })
  const have = await client.read<{ order_documents?: Array<{ file_name?: string; type?: string; order_id?: string }> } | null>("/api/orders/documents", { order_ids: orderId })
  if ((have?.order_documents ?? []).some((d) => d.file_name === fileName && d.type === INVOICE_TYPE)) {
    await note()
    return { fileName, already: true }
  }
  const session = new WriterSession(svc, "documents", rows.get("documents"))
  try {
    const refused = invoiceError(await client.write<unknown>("documents", "POST", `/api/orders/${seg(orderId)}/documents`, invoiceForm(fileName, input.pdf, INVOICE_TYPE)))
    if (refused) throw new EmpikApiError(400, `Empik refused the invoice: ${refused}`, false)
    await session.record({ kind: "ok" })
  } catch (err) {
    await session.record(outcomeOfError(err))
    await session.flush()
    throw new MedusaError(MedusaError.Types.INVALID_DATA, errorText(err))
  }
  await session.flush()
  await note()
  return { fileName, already: false }
}
