import type { CounterDraft, FactDraft, SummaryDraft } from "./kit-routes"
import { IMPORT_MAX_ATTEMPTS, WRITE_MAX_ATTEMPTS, type EmpikWrites } from "./order-input"

/**
 * Empik in the koda.integration/1 contract, as pure functions over the
 * plugin's own rows (testable without a database): one line per Medusa
 * order that came from Empik, one line per product as Empik knows its
 * variants, and the board counters.
 *
 * An order is Empik's when an `empik_order` row of the current mode names it
 * (`medusa_order_id`), never because of order metadata. Links stay inside
 * the admin, on the Empik page.
 */

export const EMPIK_EXTERNAL_HOSTS: readonly string[] = []

export const ADMIN_PATH = "/empik"

export type EmpikOrderRowLite = {
  id: string
  empik_order_id: string
  state?: string | null
  attempts?: number | null
  empik_writes?: EmpikWrites | null
  updated_at?: string | Date | null
}

export type EmpikOrderContext = {
  /** The orderStatus writer is allowed and armed: Empik hears about the order. */
  statusArmed: boolean
  demo: boolean
}

const t = (key: string, params?: Record<string, string | number>) => ({ key: `integration.order.${key}`, ...(params ? { params } : {}) })
const p = (key: string, params?: Record<string, string | number>) => ({ key: `integration.product.${key}`, ...(params ? { params } : {}) })

type Line = Pick<SummaryDraft, "state" | "title">

/** A failed import with no attempt left: it waits for a person like a held one. */
export function importExhausted(row: Pick<EmpikOrderRowLite, "state" | "attempts">): boolean {
  return row.state === "failed" && (row.attempts ?? 0) >= IMPORT_MAX_ATTEMPTS
}

/** Where the order stands between Medusa and Empik, the most urgent first. */
export function empikOrderLine(row: EmpikOrderRowLite): Line {
  const w = row.empik_writes ?? {}
  if (row.state === "held" || importExhausted(row)) return { state: "attention", title: t("importHeld") }
  if (row.state === "failed") return { state: "active", title: t("importRetrying") }
  if (row.state === "importing") return { state: "active", title: t("importing") }
  /* Out of attempts before the note: afterWriteFailure writes both. */
  if ((w.attempts ?? 0) >= WRITE_MAX_ATTEMPTS) return { state: "failed", title: t("writeFailed") }
  if (w.attention) return { state: "attention", title: t("writeAttention") }
  if (w.canceled_by_empik_at) return { state: "none", title: t("canceledAtEmpik") }
  if (w.cancel?.sent_at) return { state: "none", title: t("cancelSent") }
  if (w.cancel) return { state: "active", title: t("cancelQueued") }
  if (w.shipment?.sent_at) return { state: "ok", title: t("sent") }
  if (w.shipment) return { state: "active", title: t("shipmentQueued") }
  return { state: "active", title: t("imported") }
}

/** The line of one Medusa order from its Empik row. */
export function empikOrderSummary(row: EmpikOrderRowLite, ctx: EmpikOrderContext): SummaryDraft {
  const line = empikOrderLine(row)
  const w = row.empik_writes ?? {}
  let detail: SummaryDraft["detail"]
  if (line.state === "active" && !ctx.statusArmed && row.state === "imported") detail = t("notArmed")
  else if (w.error && line.state === "active") detail = t("lastError")
  if (ctx.demo) detail = detail ?? t("demo")
  const fact: FactDraft = {
    slot: "channel",
    priority: 80,
    code: "empik",
    value: { key: "integration.fact.channel", params: { number: row.empik_order_id } },
    link: { kind: "admin", href: ADMIN_PATH },
  }
  return {
    ...line,
    ...(detail ? { detail } : {}),
    facts: [fact],
    links: [{ kind: "admin", href: ADMIN_PATH }],
    widget: "empik.order",
    updatedAt: row.updated_at ?? null,
  }
}

export type EmpikOfferRowLite = { state: string; problems?: readonly unknown[] | null }

/** The line of one product: its variants as Empik offers; undefined when none was ever read. */
export function productSummary(rows: readonly EmpikOfferRowLite[]): SummaryDraft | undefined {
  if (rows.length === 0) return undefined
  /* Inactive variants left the channel: they do not count against "on Empik". */
  const live = rows.filter((r) => r.state !== "inactive")
  const count = (s: string) => live.filter((r) => r.state === s).length
  const errors = count("error")
  const synced = count("synced")
  const pending = count("pending") + count("sending")
  const total = live.length
  let line: Line
  if (errors > 0) line = { state: "failed", title: p("errors", { count: errors }) }
  else if (pending > 0) line = { state: "active", title: p("pending", { count: pending }) }
  else if (synced === 0) line = { state: "none", title: p("inactive") }
  else line = { state: "ok", title: p("onEmpik") }
  return {
    ...line,
    facts: [{ slot: "listing", priority: 50, code: "empik", value: { key: "integration.fact.listing", params: { done: synced, total } }, link: { kind: "admin", href: ADMIN_PATH } }],
    links: [{ kind: "admin", href: ADMIN_PATH }],
    widget: "empik.product",
  }
}

export type EmpikCounts = {
  /** Orders Empik waits for and the plugin does not accept by itself. */
  acceptance: number
  /** Open returns of Empik orders. */
  returns: number
  /** Imports that wait for a person: held, or failed with no attempt left. */
  importsHeld: number
  /** Imported orders whose writes to Empik need a person. */
  writesAttention: number
  /** Whether `writesAttention` stopped at the scan limit. */
  writesCapped: boolean
  /** Variants Empik refused or a problem keeps off Empik. */
  offerErrors: number
  /** Writers stopped by their breaker. */
  writersTripped: number
}

/** Board counters of the current mode. */
export function empikCounters(c: EmpikCounts): CounterDraft[] {
  const link = { kind: "admin" as const, href: ADMIN_PATH }
  return [
    { key: "acceptance_waiting", scope: "orders", count: c.acceptance, tone: "red", link, entity: "order" },
    { key: "imports_held", scope: "orders", count: c.importsHeld, tone: "red", link, entity: "order" },
    { key: "writes_attention", scope: "orders", count: c.writesAttention, ...(c.writesCapped ? { capped: true } : {}), tone: "orange", link, entity: "order" },
    { key: "returns_open", scope: "orders", count: c.returns, tone: "orange", link, entity: "order" },
    { key: "offer_errors", scope: "products", count: c.offerErrors, tone: "red", link, entity: "product" },
    { key: "writers_tripped", scope: "integration", count: c.writersTripped, tone: "red", link },
  ]
}

/** An imported order whose writes need a person (the same rule as the line's "attention" and "failed"). */
export function writesNeedPerson(w: EmpikWrites | null | undefined): boolean {
  return Boolean(w?.attention) || (w?.attempts ?? 0) >= WRITE_MAX_ATTEMPTS
}
