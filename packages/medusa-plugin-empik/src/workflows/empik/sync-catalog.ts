/**
 * THE CATALOG RUN: the Medusa channel read, every variant built as an Empik
 * offer, the rows written, and what changed sent by the writers that are
 * armed. In this order:
 *
 *   1. the results of the files sent before (Empik works through a file
 *      minutes later, and "complete" still may hold refused lines);
 *   2. the offer list of the shop, when it is due: the truth about what is
 *      on Empik, its quantity and price, and why buyers do not see it.
 *      Offers made outside the plugin are matched by SKU here;
 *   3. the product cards of the variants without an offer, by EAN;
 *   4. the files: new offers and changed content (offers writer),
 *      quantities and prices (stock writer).
 *
 * Without an armed writer steps 1 to 3 still run, so the admin shows what
 * would go and what blocks it. One run at a time, across processes. A
 * failed catalog read, or an offer list never read, sends nothing.
 */

import { LIMITS, type OfferState, type Origin, type WriterKey } from "../../modules/empik/lib/constants"
import type { CatalogRunResult } from "../../modules/empik/lib/contract"
import { demoEan } from "../../modules/empik/lib/demo-empik"
import { EmpikApiError, seg, type EmpikClient } from "../../modules/empik/lib/empik-client"
import { IMPORT_TIMEOUT_MS, PATHS, fileForm, importIdOf, parseReport, parseStatus, type ImportKind, type SentLine } from "../../modules/empik/lib/imports"
import { buildOffer, duplicateSkus, offerBody, type BuiltOffer } from "../../modules/empik/lib/offer-payload"
import { REFUSED_PAUSE_MS, attemptHash, cardKey, parseCards, parseRemoteOffer, planOffers, problemsOf, type OfferRowLite, type RemoteOffer } from "../../modules/empik/lib/offer-sync"
import { OFFER_FIELDS, priceOf } from "../../modules/empik/lib/offers"
import { demandOf, takenUnits, type StoredLine } from "../../modules/empik/lib/order-input"
import { readCursor, writeCursor } from "../../modules/empik/lib/run-lease"
import { timeOf } from "../../modules/empik/lib/schedule"
import { accountOf, empikClient, empikSvc, orderScope, type EmpikServiceLike, type Row } from "../../modules/empik/lib/store"
import { CatalogError, loadEmpikCatalog } from "./catalog"
import { chunks, errorText, queryOf, sqlOf, taxesOf, withRun, type Scope } from "./runtime"
import { WriterSession, effectiveWriters, outcomeOfError } from "./writers"

export const CATALOG_RUN = "catalog"
export const OFFER_LIST = "offers-list"
/* One slot for every account, unlike the orders: the offer rows describe the account listed LAST, whichever it was. */
const LAST_LIST = "last"

/** The offer list is read again after this, so a change made in the Empik panel heals. */
const LIST_EVERY_MS = 6 * 3_600_000
/** After sent files the list is read sooner: it says whether buyers see the new offers. */
const LIST_AFTER_SYNC_MS = 60 * 60_000
/** A missing product card is looked up again after this. */
const CARD_RECHECK_MS = 24 * 3_600_000
/** Card lookups per run (100 EANs each): the rest follows in the next run. */
const CARD_CALLS_PER_RUN = 20
/** Empik takes one file of a kind per minute. */
const FILE_GAP_MS = 60_000
/** While a file of a kind is being worked through no second one goes, up to this. */
const FILE_WAIT_MS = 30 * 60_000
/** The pause before the first look at the result of a file just sent. */
const FIRST_LOOK_MS = 5_000

async function allRows(svc: EmpikServiceLike, demo: boolean): Promise<Row[]> {
  const out: Row[] = []
  for (let skip = 0; skip < 1_000_000; skip += 1000) {
    const page = await svc.listEmpikOffers({ demo }, { take: 1000, skip, order: { id: "ASC" }, select: OFFER_FIELDS })
    out.push(...page)
    if (page.length < 1000) break
  }
  return out
}

/** The offer rows of one run: changed in memory, written in one go, and always before an import is marked finished. */
class OfferTable {
  readonly rows = new Map<string, Row>()
  private readonly patches = new Map<string, Record<string, unknown>>()
  private readonly svc: EmpikServiceLike

  constructor(svc: EmpikServiceLike, rows: readonly Row[]) {
    this.svc = svc
    for (const r of rows) this.rows.set(r.id, r)
  }

  set(id: string, patch: Record<string, unknown>): void {
    const row = this.rows.get(id)
    if (!row) return
    const changed = Object.entries(patch).filter(([k, v]) => JSON.stringify(row[k] ?? null) !== JSON.stringify(v ?? null))
    if (changed.length === 0) return
    const diff = Object.fromEntries(changed)
    Object.assign(row, diff)
    this.patches.set(id, { ...(this.patches.get(id) ?? {}), ...diff })
  }

  async flush(): Promise<void> {
    const list = [...this.patches.entries()].map(([id, p]) => ({ id, ...p }))
    this.patches.clear()
    for (const part of chunks(list, 200)) await this.svc.updateEmpikOffers(part)
  }
}

const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null)
const price = (amount: number) => ({ amount, currency_code: "pln" })

function asLite(r: Row): OfferRowLite {
  return {
    id: r.id,
    key: String(r.key),
    sku: text(r.sku),
    origin: r.origin === "plugin" || r.origin === "adopted" ? (r.origin as Origin) : null,
    listed: r.listed === true,
    content_hash: text(r.content_hash),
    price: priceOf(r.price),
    quantity: typeof r.quantity === "number" ? r.quantity : null,
    refused_hash: text(r.refused_hash),
    retry_at: (r.retry_at as Date | string | null) ?? null,
    demo: r.demo === true,
  }
}

/* ---- 1. the results of sent files -------------------------------------- */

type PendingImport = { id: string; kind: ImportKind; remoteId: string; lines: SentLine[]; submittedAt: number }

/*
 * Whole offers last: the quantity of such a file is older than the one sent
 * past it, and Empik may have worked through the two in any order. Read last,
 * it leaves the row with the old quantity, so the current one goes again.
 */
async function pendingImports(svc: EmpikServiceLike, demo: boolean): Promise<PendingImport[]> {
  const rows = await svc.listEmpikImports({ demo, status: "pending" }, { take: null, order: { submitted_at: "ASC" } })
  return offersLast(rows.map((r) => ({ id: r.id, kind: String(r.kind) as ImportKind, remoteId: String(r.remote_id), lines: Array.isArray(r.lines) ? (r.lines as SentLine[]) : [], submittedAt: timeOf(r.submitted_at) ?? 0 })))
}

const offersLast = (list: readonly PendingImport[]): PendingImport[] => [...list.filter((i) => i.kind !== "offers"), ...list.filter((i) => i.kind === "offers")]

function statusCall(imp: PendingImport): { path: string; query: Record<string, string> } {
  if (imp.kind === "stock") return { path: `${PATHS.stock}/${seg(imp.remoteId)}/status`, query: {} }
  if (imp.kind === "prices") return { path: PATHS.prices, query: { import_id: imp.remoteId } }
  return { path: `/api/offers/imports/${seg(imp.remoteId)}`, query: {} }
}

function reportPath(imp: PendingImport): string {
  return `${imp.kind === "offers" ? "/api/offers/imports" : PATHS[imp.kind]}/${seg(imp.remoteId)}/error_report`
}

type FollowCounts = { accepted: number; refused: number }

/** One look at one sent file. True when it ended (well or not) and its lines are settled. */
async function follow(client: EmpikClient, svc: EmpikServiceLike, table: OfferTable, imp: PendingImport, counts: FollowCounts): Promise<boolean> {
  const now = new Date()
  const call = statusCall(imp)
  const status = parseStatus(imp.kind, await client.read<unknown>(call.path, call.query))
  const close = async (patch: Record<string, unknown>) => {
    /* The rows first: a crash in between only reads the same result again. */
    await table.flush()
    await svc.updateEmpikImports([{ id: imp.id, lines: null, finished_at: now, ...patch }])
  }
  const refuse = (l: SentLine, message: string, named = true) => {
    counts.refused++
    const row = table.rows.get(l.row_id)
    table.set(l.row_id, {
      last_error: message.slice(0, 500),
      refused_hash: attemptHash(imp.kind, { contentHash: l.content_hash, price: l.price, quantity: l.quantity }),
      retry_at: new Date(now.getTime() + REFUSED_PAUSE_MS),
      /* Refused before it existed: whoever makes this offer later, it is not the plugin's. */
      ...(imp.kind === "offers" && named && row?.listed !== true ? { origin: null } : {}),
    })
  }
  if (status.kind === "pending") {
    if (now.getTime() - imp.submittedAt < IMPORT_TIMEOUT_MS) return false
    await close({ status: "failed", last_error: "Empik gave no result in time; the lines are sent again." })
    return true
  }
  if (status.kind === "dead") {
    const message = `Empik did not process the file: ${status.status}${status.reason ? ` (${status.reason})` : ""}`
    for (const l of imp.lines) refuse(l, message)
    await close({ status: "failed", refused: imp.lines.length, last_error: message })
    return true
  }
  const refused = status.errors > 0 || status.report ? parseReport(await client.readText(reportPath(imp))) : new Map<string, string>()
  /* Fewer lines named than refused: nobody knows which ones went through, so none counts as taken. */
  const unreadable = imp.lines.filter((l) => refused.has(l.sku)).length < status.errors
  for (const l of imp.lines) {
    const named = refused.get(l.sku)
    const message = named ?? (unreadable ? `Empik refused lines of the file (${status.errors}) without naming all of them` : undefined)
    if (message) {
      refuse(l, message, named !== undefined)
      continue
    }
    counts.accepted++
    const row = table.rows.get(l.row_id)
    const ownError = imp.kind === "offers" || !row?.refused_hash || String(row.refused_hash).startsWith(`${imp.kind}:`)
    table.set(l.row_id, {
      ...(imp.kind === "offers" ? { listed: true, content_hash: l.content_hash ?? null } : {}),
      ...(l.price !== undefined ? { price: price(l.price) } : {}),
      ...(l.quantity !== undefined ? { quantity: l.quantity } : {}),
      ...(ownError ? { last_error: null, refused_hash: null, retry_at: null } : {}),
      synced_at: now,
    })
  }
  await close({ status: "done", refused: unreadable ? imp.lines.length : imp.lines.filter((l) => refused.has(l.sku)).length })
  return true
}

/* ---- 2. the offer list -------------------------------------------------- */

/**
 * Every offer of the shop. `complete` only when as many DIFFERENT offers came
 * as Empik counts: pages are cut by position, so a list that moves while it is
 * read repeats one offer and skips another. Sorted by title, because the
 * default order (price) moves with every price change.
 */
async function remoteOffers(client: EmpikClient): Promise<{ offers: Map<string, RemoteOffer>; complete: boolean }> {
  const offers = new Map<string, RemoteOffer>()
  const seen = new Set<string>()
  for (let offset = 0; offset < 1_000_000; offset += LIMITS.page) {
    const body = await client.read<{ offers?: unknown; total_count?: unknown } | null>("/api/offers", { max: LIMITS.page, offset, sort: "productTitle" })
    if (!body || !Array.isArray(body.offers)) throw new Error("Empik GET /api/offers: the answer holds no offers")
    for (const raw of body.offers) {
      seen.add(String((raw as { offer_id?: unknown } | null)?.offer_id))
      const offer = parseRemoteOffer(raw)
      if (offer) offers.set(offer.sku, offer)
    }
    const total = typeof body.total_count === "number" ? body.total_count : null
    if (body.offers.length === 0 || body.offers.length < LIMITS.page || (total !== null && seen.size >= total)) return { offers, complete: total === null || seen.size >= total }
  }
  return { offers, complete: false }
}

/** The rows learn what Empik has. `busy` rows wait for their own file. */
function applyList(table: OfferTable, list: { offers: Map<string, RemoteOffer>; complete: boolean }, busy: ReadonlyMap<string, number>): number {
  let matched = 0
  for (const r of table.rows.values()) {
    /* Only the row keyed by the SKU itself: a SKU two variants share matches neither. */
    const offer = r.sku && r.key === r.sku ? list.offers.get(String(r.sku)) : undefined
    if (offer) {
      matched++
      table.set(r.id, {
        listed: true,
        origin: r.origin ?? "adopted",
        offer_id: offer.offerId,
        active: offer.active,
        inactivity: offer.inactivity,
        quantity: offer.quantity,
        ...(offer.price !== null ? { price: price(offer.price) } : {}),
      })
    } else if (list.complete && r.listed === true && !busy.has(r.id)) {
      /* Deleted on Empik. */
      table.set(r.id, { listed: false, origin: null, offer_id: null, active: null, inactivity: null, quantity: null, price: null, content_hash: null })
    }
  }
  return matched
}

/* ---- 3. the product cards ------------------------------------------------ */

async function checkCards(client: EmpikClient, table: OfferTable, byKey: ReadonlyMap<string, BuiltOffer>, now: number): Promise<void> {
  const due = [...table.rows.values()].filter((r) => {
    const b = byKey.get(String(r.key))
    if (!b?.ean || r.listed === true || b.problems.includes("bad_ean")) return false
    if (r.card_ean !== b.ean || !r.card) return true
    return r.card === "missing" && now - (timeOf(r.card_checked_at) ?? 0) >= CARD_RECHECK_MS
  })
  for (const part of chunks(due, LIMITS.references).slice(0, CARD_CALLS_PER_RUN)) {
    const eanOf = (r: Row) => String(byKey.get(String(r.key))?.ean)
    const found = parseCards(await client.read<unknown>("/api/products", { product_references: part.map((r) => `EAN|${eanOf(r)}`).join(",") }))
    for (const r of part) table.set(r.id, { card: found.has(cardKey(eanOf(r))) ? "found" : "missing", card_ean: eanOf(r), card_checked_at: new Date(now) })
  }
}

/* ---- the run --------------------------------------------------------------- */

function stateFor(r: Row, b: BuiltOffer | undefined, sending: boolean): OfferState {
  if (!b) return "inactive"
  const listed = r.listed === true
  if (sending) return "sending"
  if (problemsOf(b, listed).length > 0 || r.last_error) return "error"
  if (!listed) return "pending"
  const same = r.quantity === b.quantity && priceOf(r.price) === b.price && (r.origin !== "plugin" || r.content_hash === b.contentHash || b.problems.length > 0)
  return same ? "synced" : "pending"
}

export async function runEmpikCatalogSync(scope: Scope, input: { trigger?: string } = {}): Promise<CatalogRunResult> {
  const out = await withRun(scope, CATALOG_RUN, async (): Promise<CatalogRunResult> => {
    const started = Date.now()
    const svc = empikSvc(scope)
    const o = svc.getOptions()
    const logger = svc.getLogger()
    const sql = sqlOf(scope)
    const errors: string[] = []
    const guard = async (what: string, fn: () => Promise<void>): Promise<boolean> => {
      try {
        await fn()
        return true
      } catch (err) {
        errors.push(`${what}: ${errorText(err)}`)
        return false
      }
    }

    /*
     * Units Empik buyers took that Medusa does not hold yet are not offered
     * twice. Read BEFORE the stock: an order imported in between counts
     * twice for one run, never not at all.
     */
    const open = await svc.listEmpikOrders({ ...orderScope(o), ...takenUnits() }, { take: null, select: ["id", "lines"] })
    const demand = demandOf(open.map((r) => ({ lines: Array.isArray(r.lines) ? (r.lines as StoredLine[]) : null })))

    let catalog
    try {
      catalog = await loadEmpikCatalog(queryOf(scope), o, taxesOf(scope))
    } catch (err) {
      const code = err instanceof CatalogError ? err.code : null
      logger.warn(`[empik] The catalog run (${input.trigger ?? "manual"}) could not read the catalog: ${errorText(err)}`)
      return { status: "failed", error: errorText(err), code }
    }

    /* Demo variants rarely have an EAN: a made-up one shows the whole path. */
    const variants = o.demo ? catalog.variants.map((v) => ({ ...v, ean: v.ean ?? demoEan(v.id) })) : catalog.variants
    const duplicates = duplicateSkus(variants)
    const built = variants.map((v) => buildOffer(v, o.catalog, demand, duplicates))
    const byKey = new Map(built.map((b) => [b.key, b]))

    const existing = await allRows(svc, o.demo)
    const known = new Set(existing.map((r) => String(r.key)))
    for (const part of chunks(built.filter((b) => !known.has(b.key)), 500)) {
      existing.push(...(await svc.createEmpikOffers(part.map((b) => ({ key: b.key, sku: b.sku, ean: b.ean, variant_id: b.variantId, product_id: b.productId, title: b.title, problems: b.problems, demo: o.demo })))))
    }
    const table = new OfferTable(svc, existing)
    for (const r of table.rows.values()) {
      const b = byKey.get(String(r.key))
      if (b) table.set(r.id, { sku: b.sku, ean: b.ean, variant_id: b.variantId, product_id: b.productId, title: b.title })
    }

    const { rows: writerRowMap, states } = await effectiveWriters(svc)
    const on = { offers: states.get("offers")?.effective === true, stock: states.get("stock")?.effective === true }
    const client = empikClient(o, (["offers", "stock"] as const satisfies readonly WriterKey[]).filter((k) => on[k]), logger)
    const sessions = { offers: new WriterSession(svc, "offers", writerRowMap.get("offers")), stock: new WriterSession(svc, "stock", writerRowMap.get("stock")) }
    const followed: FollowCounts = { accepted: 0, refused: 0 }
    const sent = { offers: 0, stock: 0, prices: 0 }
    const account = accountOf(o)
    let pending = await pendingImports(svc, o.demo)
    let listReady = false

    const followAll = async () => {
      const left: PendingImport[] = []
      for (const imp of offersLast(pending)) {
        let ended = false
        await guard(`${imp.kind} file`, async () => {
          ended = await follow(client as EmpikClient, svc, table, imp, followed)
        })
        if (!ended) left.push(imp)
      }
      pending = left
    }
    const busyOffers = () => new Map(pending.filter((i) => i.kind === "offers").flatMap((i) => i.lines.map((l) => [l.row_id, l.quantity ?? 0] as const)))
    const readList = async () => {
      const at = new Date()
      let list = await remoteOffers(client as EmpikClient)
      for (let again = 0; again < 2 && !list.complete; again++) list = await remoteOffers(client as EmpikClient)
      applyList(table, list, busyOffers())
      await table.flush()
      /* Nothing is created or written off from half a list. */
      if (!list.complete) throw new Error("the list changed while it was read; the next run reads it again")
      await writeCursor(sql, OFFER_LIST, LAST_LIST, `${account} ${at.toISOString()}`)
    }

    if (client) {
      const lastList = await readCursor(sql, OFFER_LIST, LAST_LIST)
      const listAt = lastList?.startsWith(`${account} `) ? timeOf(lastList.slice(account.length + 1)) : null
      if (listAt === null) {
        /* The first read of this account: whatever the rows say is about another one. */
        for (const imp of pending) await svc.updateEmpikImports([{ id: imp.id, status: "failed", lines: null, finished_at: new Date(), last_error: "Sent to another Empik account." }])
        pending = []
        for (const r of table.rows.values()) table.set(r.id, { listed: false, origin: null, offer_id: null, active: null, inactivity: null, quantity: null, price: null, content_hash: null, card: null, card_ean: null, refused_hash: null, retry_at: null, last_error: null })
      }
      await followAll()
      const lastSync = Math.max(0, ...[...table.rows.values()].map((r) => timeOf(r.synced_at) ?? 0))
      const age = listAt === null ? Number.POSITIVE_INFINITY : started - listAt
      let fresh = false
      if (o.demo || age >= LIST_EVERY_MS || (lastSync > (listAt ?? 0) && age >= LIST_AFTER_SYNC_MS)) fresh = await guard("offer list", readList)
      listReady = fresh || listAt !== null
      if (listReady) await guard("product cards", () => checkCards(client, table, byKey, started))

      /* The card is the last thing an offer needs. An unknown card waits without an error. */
      for (const r of table.rows.values()) {
        const b = byKey.get(String(r.key))
        if (b?.ean && r.listed !== true && r.card === "missing" && r.card_ean === b.ean && !b.problems.includes("no_card")) b.problems.push("no_card")
      }
      const plan = () => {
        const p = planOffers([...table.rows.values()].map(asLite), built, { demo: o.demo, now: started, busy: busyOffers() })
        return { ...p, offers: p.offers.filter((l) => table.rows.get(l.rowId)?.listed === true || table.rows.get(l.rowId)?.card === "found") }
      }
      let todo = plan()
      /* A whole offer replaces what is on Empik: never over one a person made since the last list. */
      if (listReady && !fresh && on.offers && todo.offers.some((l) => table.rows.get(l.rowId)?.listed !== true)) {
        fresh = await guard("offer list", readList)
        todo = plan()
      }
      if (!fresh) todo.offers = todo.offers.filter((l) => table.rows.get(l.rowId)?.listed === true)

      /* ---- 4. the files ---- */
      const recent = await svc.listEmpikImports({ demo: o.demo, submitted_at: { $gte: new Date(started - FILE_GAP_MS) } }, { take: null, select: ["id", "kind"] })
      const submit = async (kind: ImportKind, writer: "offers" | "stock", lines: SentLine[], body: () => Record<string, unknown> | FormData) => {
        if (lines.length === 0 || !listReady || !on[writer] || sessions[writer].tripped) return
        if (!o.demo && recent.some((r) => r.kind === kind)) return
        if (pending.some((i) => i.kind === kind && started - i.submittedAt < FILE_WAIT_MS)) return
        const before = new Map(lines.map((l) => [l.row_id, table.rows.get(l.row_id)?.origin ?? null]))
        if (kind === "offers") {
          /* Noted before the call: after a lost answer the plugin still knows its own offers. */
          for (const l of lines) if (!before.get(l.row_id)) table.set(l.row_id, { origin: "plugin" })
          await table.flush()
        }
        try {
          const id = importIdOf(await client.write<unknown>(writer, "POST", PATHS[kind], body()))
          if (!id) throw new Error(`Empik POST ${PATHS[kind]}: the answer holds no import id`)
          const submitted_at = new Date()
          const [made] = await svc.createEmpikImports([{ kind, remote_id: id, status: "pending", lines, line_count: lines.length, submitted_at, demo: o.demo }])
          pending.push({ id: made.id, kind, remoteId: id, lines, submittedAt: submitted_at.getTime() })
          sent[kind] = lines.length
          await sessions[writer].record({ kind: "ok" })
        } catch (err) {
          const outcome = outcomeOfError(err)
          errors.push(`${kind}: ${errorText(err)}`)
          await sessions[writer].record(outcome)
          /* A clear refusal of the whole call: none of these offers exists. */
          if (kind === "offers" && err instanceof EmpikApiError && err.status >= 400 && err.status < 500) for (const l of lines) if (!before.get(l.row_id)) table.set(l.row_id, { origin: null })
        }
      }
      const offerLines = todo.offers.slice(0, LIMITS.offersPerCall)
      await submit(
        "offers",
        "offers",
        offerLines.map((l) => ({ row_id: l.rowId, sku: String(l.built.sku), price: l.price, quantity: l.quantity, content_hash: l.built.contentHash })),
        () => ({ offers: offerLines.map((l) => offerBody(String(l.built.sku), l.built.content, { price: l.price, quantity: l.quantity })) }),
      )
      /* An offer whose whole body waits or cannot go now still gets its quantity and price. */
      const wholeSent = new Set(sent.offers > 0 ? offerLines.map((l) => l.rowId) : [])
      for (const l of todo.offers) {
        const row = table.rows.get(l.rowId)
        if (wholeSent.has(l.rowId) || row?.listed !== true) continue
        if (row.quantity !== l.quantity) todo.stock.push({ rowId: l.rowId, sku: String(l.built.sku), quantity: l.quantity })
        if (priceOf(row.price) !== l.price) todo.prices.push({ rowId: l.rowId, sku: String(l.built.sku), price: l.price })
      }
      const stockLines: SentLine[] = todo.stock.map((l) => ({ row_id: l.rowId, sku: l.sku, quantity: l.quantity }))
      const priceLines: SentLine[] = todo.prices.map((l) => ({ row_id: l.rowId, sku: l.sku, price: l.price }))
      await submit("stock", "stock", stockLines, () => fileForm("stock", stockLines))
      await submit("prices", "stock", priceLines, () => fileForm("prices", priceLines))
      const waiting = todo.offers.length - sent.offers + (todo.stock.length - sent.stock) + (todo.prices.length - sent.prices)

      if (sent.offers + sent.stock + sent.prices > 0) {
        await client.wait(FIRST_LOOK_MS)
        await followAll()
        if (o.demo) await guard("offer list", readList)
      }
      return finish(waiting)
    }
    return finish(0)

    async function finish(waiting: number): Promise<CatalogRunResult> {
      const sending = new Set(pending.flatMap((i) => i.lines.map((l) => l.row_id)))
      for (const r of table.rows.values()) {
        const b = byKey.get(String(r.key))
        table.set(r.id, { state: stateFor(r, b, sending.has(r.id)), ...(b ? { problems: problemsOf(b, r.listed === true) } : {}) })
      }
      await table.flush()
      await sessions.offers.flush()
      await sessions.stock.flush()
      const result: CatalogRunResult = {
        status: "ran",
        demo: o.demo,
        variants: built.length,
        blocked: [...table.rows.values()].filter((r) => {
          const b = byKey.get(String(r.key))
          return b && problemsOf(b, r.listed === true).length > 0
        }).length,
        matched: [...table.rows.values()].filter((r) => r.listed === true && byKey.has(String(r.key))).length,
        sent,
        accepted: followed.accepted,
        refused: followed.refused,
        waiting: Math.max(0, waiting),
        pending: pending.length,
        writers: on,
        errors,
        duration_ms: Date.now() - started,
      }
      const note = `[empik] Catalog run (${input.trigger ?? "manual"}): ${result.variants} variants, ${result.matched} on Empik, ${result.blocked} blocked; sent ${sent.offers} offers, ${sent.stock} quantities, ${sent.prices} prices; ${result.accepted} taken, ${result.refused} refused, ${result.waiting} waiting${errors.length ? `; errors: ${errors.join("; ")}` : ""}.`
      if (errors.length > 0) logger.warn(note)
      else logger.info(note)
      return result
    }
  })
  return out ?? { status: "skipped", reason: "running" }
}
