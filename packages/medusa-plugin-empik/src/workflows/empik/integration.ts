import { ORDER_TABLE, WRITERS } from "../../modules/empik/lib/constants"
import { rowsOf, type SqlRunner } from "../../modules/empik/lib/run-lease"
import { ADMIN_PATH, EMPIK_EXTERNAL_HOSTS, empikCounters, empikOrderSummary, productSummary, writesNeedPerson, type EmpikOrderRowLite, type EmpikOfferRowLite } from "../../modules/empik/lib/integration"
import { integrationEn, integrationPl } from "../../modules/empik/lib/integration-texts"
import { KIT_META } from "../../modules/empik/lib/kit-meta"
import { integrationRoutes, type MessageDraft, type SummaryDraft } from "../../modules/empik/lib/kit-routes"
import { ACCEPTANCE_STATE, IMPORT_MAX_ATTEMPTS, WRITE_MAX_ATTEMPTS, type EmpikWrites } from "../../modules/empik/lib/order-input"
import { empikSvc, orderScope, type EmpikServiceLike, type Row } from "../../modules/empik/lib/store"
import { modeOf, stateOf, writerRows } from "./writers"

/**
 * koda.integration/1 for Empik: the manifest, one line per Medusa order
 * that came from Empik and per product with variants on Empik, and the board
 * counters, read from the plugin's tables. Reads only: no Empik call, no
 * write.
 *
 *   GET /admin/empik/integration
 *   GET /admin/empik/integration/summary?entity=order&id=order_...
 *   GET /admin/empik/integration/attention?scope=orders
 */

const ORDER_LITE = ["id", "empik_order_id", "state", "attempts", "medusa_order_id", "empik_writes", "updated_at"]
/** Without the database connection (tests): imported orders scanned for writes that need a person; a full scan reads as "capped". */
const WRITES_SCAN = 1000
/** The run lease rows whose `last_run_at` tells when Empik was last read. */
const RUN_ROWS = ["catalog", "orders-run"]
/* ContainerRegistrationKeys.PG_CONNECTION, spelled out: the scope of a test has no database. */
const PG_CONNECTION = "__pg_connection__"

function sqlOrNull(scope: { resolve: (key: string) => unknown }): SqlRunner | null {
  try {
    const sql = scope.resolve(PG_CONNECTION) as SqlRunner | undefined
    return sql && typeof sql.raw === "function" ? sql : null
  } catch {
    return null
  }
}

/** Imported orders whose writes wait for a person, counted in the database (every row, no cap). */
async function writesAttention(svc: EmpikServiceLike, sql: SqlRunner | null): Promise<{ count: number; capped: boolean }> {
  const o = svc.getOptions()
  if (sql) {
    const result = await sql.raw(
      `select count(*)::int as "n" from "${ORDER_TABLE}"
       where "account" like ? and "state" = 'imported' and "deleted_at" is null
         and ("empik_writes"->>'attention' is not null or coalesce(("empik_writes"->>'attempts')::int, 0) >= ?)`,
      [o.demo ? "demo" : `${o.environment}%`, WRITE_MAX_ATTEMPTS],
    )
    return { count: Number(rowsOf<{ n: number }>(result)[0]?.n ?? 0), capped: false }
  }
  const rows = await svc.listEmpikOrders({ ...orderScope(o), state: "imported" }, { take: WRITES_SCAN, order: { updated_at: "DESC" }, select: ["id", "empik_writes"] })
  return { count: rows.filter((r) => writesNeedPerson(writesOf(r))).length, capped: rows.length >= WRITES_SCAN }
}

async function writerStates(svc: EmpikServiceLike) {
  const rows = await writerRows(svc)
  return WRITERS.map((key) => {
    const row = rows.get(key) ?? null
    /* A breaker of another mode does not stop this one: the writer is disarmed there anyway. */
    return { ...stateOf(svc, key, row), tripped: Boolean(row?.tripped_at) && row?.mode === modeOf(svc) }
  })
}

const writesOf = (r: Row): EmpikWrites | null => (r.empik_writes && typeof r.empik_writes === "object" ? (r.empik_writes as EmpikWrites) : null)

const iso = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : typeof v === "string" && v ? v : null)

export const empikIntegration = integrationRoutes({
  ns: KIT_META.ns,
  package: KIT_META.pkg,
  version: KIT_META.version,
  name: KIT_META.name,
  kind: "integration",
  adminPath: ADMIN_PATH,
  entities: ["order", "product"],
  attention: ["orders", "products", "integration"],
  widgets: [
    { id: "empik.order", zone: "order.details" },
    { id: "empik.product", zone: "product.details" },
  ],
  texts: { en: integrationEn, pl: integrationPl },
  externalHosts: [...EMPIK_EXTERNAL_HOSTS],

  async status(ctx) {
    const svc = empikSvc(ctx.scope)
    const o = svc.getOptions()
    const writers = await writerStates(svc)
    const problems: MessageDraft[] = []
    if (o.demo) problems.push({ key: "integration.problem.demo" })
    else {
      if (!o.apiKey) problems.push({ key: "integration.problem.no_api_key" })
      if (o.environmentRejected) problems.push({ key: "integration.problem.environment" })
    }
    if (writers.some((w) => w.tripped)) problems.push({ key: "integration.problem.writer_tripped" })
    const runs = await svc.listEmpikWriters({ id: RUN_ROWS }, { take: null })
    const last = runs.map((r) => iso(r.last_run_at)).filter((v): v is string => v !== null).sort().pop() ?? null
    const live = Boolean(o.apiKey) && !o.environmentRejected
    return {
      mode: o.demo ? "demo" : live ? "live" : "off",
      configured: o.demo || live,
      writers: { armed: writers.filter((w) => w.effective).length, total: writers.length },
      lastSyncAt: last,
      problems,
    }
  },

  async summarize(ctx, entity, ids) {
    const out = new Map<string, SummaryDraft>()
    const svc = empikSvc(ctx.scope)
    const o = svc.getOptions()
    if (entity === "order") {
      /* The order is Empik's when a row of the current mode names it: never order metadata. */
      const rows = await svc.listEmpikOrders({ ...orderScope(o), medusa_order_id: ids }, { take: ids.length * 2, select: ORDER_LITE })
      const statusArmed = (await writerStates(svc)).find((w) => w.key === "orderStatus")?.effective ?? false
      for (const r of rows) {
        const id = String(r.medusa_order_id ?? "")
        if (!id || out.has(id)) continue
        const lite: EmpikOrderRowLite = {
          id: String(r.id),
          empik_order_id: String(r.empik_order_id ?? ""),
          state: typeof r.state === "string" ? r.state : null,
          attempts: typeof r.attempts === "number" ? r.attempts : null,
          empik_writes: writesOf(r),
          updated_at: iso(r.updated_at),
        }
        out.set(id, empikOrderSummary(lite, { statusArmed, demo: o.demo }))
      }
    } else if (entity === "product") {
      const rows = await svc.listEmpikOffers({ demo: o.demo, product_id: ids }, { take: ids.length * 100, select: ["product_id", "state", "problems"] })
      for (const id of ids) {
        const own: EmpikOfferRowLite[] = rows.filter((r) => r.product_id === id).map((r) => ({ state: String(r.state ?? ""), problems: Array.isArray(r.problems) ? r.problems : null }))
        const draft = productSummary(own)
        if (draft) out.set(id, draft)
      }
    }
    return out
  },

  async count(ctx) {
    const svc = empikSvc(ctx.scope)
    const demo = svc.getOptions().demo
    const scope = orderScope(svc.getOptions())
    const [[, acceptance], [, returns], [, held], [, exhausted], writes, [, offerErrors], writers] = await Promise.all([
      /* A question of the plugin (no stock, an unknown SKU) while Empik waits for the decision. */
      svc.listAndCountEmpikOrders({ ...scope, state: "new", empik_state: ACCEPTANCE_STATE, problems: { $ne: null } }, { take: 1, select: ["id"] }),
      svc.listAndCountEmpikOrders({ ...scope, return_open: true }, { take: 1, select: ["id"] }),
      svc.listAndCountEmpikOrders({ ...scope, state: "held" }, { take: 1, select: ["id"] }),
      /* A failed import still retrying is not a person's job yet. */
      svc.listAndCountEmpikOrders({ ...scope, state: "failed", attempts: { $gte: IMPORT_MAX_ATTEMPTS } }, { take: 1, select: ["id"] }),
      writesAttention(svc, sqlOrNull(ctx.scope as unknown as { resolve: (key: string) => unknown })),
      svc.listAndCountEmpikOffers({ demo, state: "error" }, { take: 1, select: ["id"] }),
      writerStates(svc),
    ])
    return empikCounters({
      acceptance,
      returns,
      importsHeld: held + exhausted,
      writesAttention: writes.count,
      writesCapped: writes.capped,
      offerErrors,
      writersTripped: writers.filter((w) => w.tripped).length,
    })
  },
})
