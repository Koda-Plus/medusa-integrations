/**
 * Empik in the koda.integration/1 contract: the shared conformance checks on
 * sample rows, then what Empik itself promises: an order is Empik's only when
 * a row of the current mode names it, the most urgent state of the writes
 * speaks, a product line follows its worst variant, and the counters are
 * the Empik page's.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { empikCounters, empikOrderLine, productSummary } from "../src/modules/empik/lib/integration.ts"
import { makeContext } from "../src/modules/empik/lib/kit-routes.ts"
import { resolveOptions } from "../src/modules/empik/lib/options.ts"
import { empikIntegration } from "../src/workflows/empik/integration.ts"
import { conformance } from "./kit-conformance.ts"

type R = Record<string, unknown> & { id: string }

/** Equality, a list (`in`), `$ne`, `$gte`; anything else matches. */
function matches(row: R, filters: Record<string, unknown>): boolean {
  return Object.entries(filters).every(([k, f]) => {
    const v = row[k] ?? null
    if (Array.isArray(f)) return f.includes(v)
    if (f && typeof f === "object" && !(f instanceof Date)) {
      const op = f as Record<string, unknown>
      if ("$ne" in op) return v !== op.$ne
      if ("$gte" in op) return typeof v === "number" && v >= Number(op.$gte)
      if ("$like" in op) return typeof v === "string" && v.startsWith(String(op.$like).replace(/%$/, ""))
      return true
    }
    return v === (f ?? null)
  })
}

function fakeScope(demo: boolean) {
  const writes: string[] = []
  const at = "2026-12-08T10:00:00Z"
  const tables: Record<string, R[]> = {
    orders: [
      { id: "eord_1", empik_order_id: "40100000000000-A", state: "imported", attempts: 0, medusa_order_id: "order_A", empik_writes: { shipment: { tracking: "PL1", carrier_code: "dpd", carrier_name: null, queued_at: at, sent_at: at } }, demo, account: demo ? "demo" : "production", updated_at: at },
      { id: "eord_2", empik_order_id: "40100000000001-A", state: "imported", attempts: 0, medusa_order_id: "order_B", empik_writes: { attention: "Fulfilled, cancelled on Empik" }, demo, account: demo ? "demo" : "production", updated_at: at },
      { id: "eord_3", empik_order_id: "40100000000002-A", state: "held", attempts: 1, medusa_order_id: "order_C", empik_writes: null, demo, account: demo ? "demo" : "production", updated_at: at },
      { id: "eord_4", empik_order_id: "40100000000003-A", state: "failed", attempts: 5, medusa_order_id: null, empik_writes: null, demo, account: demo ? "demo" : "production", updated_at: at },
      { id: "eord_6", empik_order_id: "40100000000006-A", state: "new", empik_state: "WAITING_ACCEPTANCE", problems: ["no_stock"], attempts: 0, medusa_order_id: null, empik_writes: null, return_open: true, demo, account: demo ? "demo" : "production", updated_at: at },
      /* A row of the other mode never speaks for the order. */
      { id: "eord_5", empik_order_id: "40100000000004-A", state: "held", attempts: 0, medusa_order_id: "order_A", empik_writes: null, demo: !demo, account: demo ? "demo" : "production", updated_at: at },
    ],
    offers: [
      { id: "eofr_1", product_id: "prod_1", state: "synced", problems: null, demo },
      { id: "eofr_2", product_id: "prod_1", state: "error", problems: ["no_card"], demo },
      { id: "eofr_3", product_id: "prod_2", state: "synced", problems: null, demo },
      { id: "eofr_4", product_id: "prod_2", state: "error", problems: ["no_price"], demo: !demo },
    ],
    writers: [
      { id: "orderStatus", armed: true, mode: demo ? "demo" : "live", tripped_at: null },
      { id: "catalog", last_run_at: "2026-12-08T09:00:00Z" },
      { id: "orders-run", last_run_at: "2026-12-08T09:30:00Z" },
    ],
  }
  const list = (t: string) => async (filters: Record<string, unknown> = {}, config: { take?: number | null } = {}) => {
    const rows = tables[t].filter((r) => matches(r, filters))
    return typeof config.take === "number" ? rows.slice(0, config.take) : rows
  }
  const count = (t: string) => async (filters: Record<string, unknown> = {}) => {
    const rows = tables[t].filter((r) => matches(r, filters))
    return [rows.slice(0, 1), rows.length]
  }
  const svc: Record<string, unknown> = {
    getOptions: () => resolveOptions({ demo, apiKey: demo ? undefined : "k", writes: { orderStatus: true } }),
    getLogger: () => ({ info() {}, warn() {}, error() {} }),
    listEmpikOrders: list("orders"),
    listAndCountEmpikOrders: count("orders"),
    listEmpikOffers: list("offers"),
    listAndCountEmpikOffers: count("offers"),
    listEmpikWriters: list("writers"),
  }
  const recorded = new Proxy(svc, {
    get(target, key: string) {
      if (key in target) return target[key]
      if (/^(create|update|delete|upsert)/.test(key)) return () => writes.push(key)
      return undefined
    },
  })
  return { scope: { resolve: (k: string) => (k === "empik" ? recorded : undefined) }, writes: () => writes }
}

const sample = fakeScope(true)
conformance({ routes: empikIntegration, scope: sample.scope, entity: "order", knownIds: ["order_A", "order_B", "order_C"], writes: sample.writes })
conformance({ routes: empikIntegration, scope: fakeScope(true).scope, entity: "product", knownIds: ["prod_1", "prod_2"] })

test("empik: an order is Empik's only through a row of the current mode", async () => {
  const ctx = makeContext({ scope: fakeScope(true).scope, lang: "en", actorId: "user_test", actorType: "user" })
  const [a, b, c, d] = await empikIntegration.build.summaries(ctx, "order", ["order_A", "order_B", "order_C", "order_Z"])
  assert.equal(a.state, "ok")
  assert.equal(b.state, "attention")
  assert.equal(c.state, "attention")
  assert.equal(d.state, "none")
})

test("empik: the most urgent state of the writes speaks", () => {
  const base = { id: "eord", empik_order_id: "e", state: "imported" }
  const at = "2026-12-08T10:00:00Z"
  assert.equal(empikOrderLine({ ...base, empik_writes: { shipment: { tracking: null, carrier_code: "dpd", carrier_name: null, queued_at: at, sent_at: at }, attention: "x" } }).state, "attention")
  assert.equal(empikOrderLine({ ...base, empik_writes: { attempts: 5, error: "x", attention: "refused 5 times" } }).state, "failed")
  assert.equal(empikOrderLine({ ...base, empik_writes: { canceled_by_empik_at: at } }).state, "none")
  assert.equal(empikOrderLine({ ...base, empik_writes: { shipment: { tracking: "PL1", carrier_code: "dpd", carrier_name: null, queued_at: at } } }).state, "active")
  assert.equal(empikOrderLine({ ...base, empik_writes: { cancel: { queued_at: at } } }).title.key, "integration.order.cancelQueued")
  assert.equal(empikOrderLine({ ...base, state: "held" }).state, "attention")
  /* A failed import with no attempt left waits for a person; one still retrying does not. */
  assert.equal(empikOrderLine({ ...base, state: "failed", attempts: 5 }).state, "attention")
  assert.equal(empikOrderLine({ ...base, state: "failed", attempts: 2 }).state, "active")
})

test("empik: a product follows its worst variant, the counters are the page's", async () => {
  assert.equal(productSummary([]), undefined)
  assert.equal(productSummary([{ state: "synced" }, { state: "error" }])?.state, "failed")
  assert.equal(productSummary([{ state: "synced" }, { state: "pending" }])?.state, "active")
  assert.equal(productSummary([{ state: "inactive" }, { state: "inactive" }])?.state, "none")
  /* A variant that left the channel does not count against the product. */
  const listed = productSummary([{ state: "synced" }, { state: "inactive" }])
  assert.deepEqual(listed?.title, { key: "integration.product.onEmpik" })
  assert.deepEqual(listed?.facts?.[0]?.value, { key: "integration.fact.listing", params: { done: 1, total: 1 } })
  const counters = empikCounters({ acceptance: 4, returns: 1, importsHeld: 2, writesAttention: 1, writesCapped: true, offerErrors: 3, writersTripped: 0 })
  assert.deepEqual(counters.map((c) => [c.key, c.scope, c.count]), [["acceptance_waiting", "orders", 4], ["imports_held", "orders", 2], ["writes_attention", "orders", 1], ["returns_open", "orders", 1], ["offer_errors", "products", 3], ["writers_tripped", "integration", 0]])
  assert.equal(counters[2].capped, true)
  assert.ok(counters.every((c) => c.link.kind === "admin" && c.link.href === "/empik"))
  /* The sample: one held plus one out of attempts, one write that needs a person, one product error of this mode. */
  const ctx = makeContext({ scope: fakeScope(true).scope, lang: "en", actorId: "user_test", actorType: "user" })
  const live = await empikIntegration.build.attention(ctx, ["orders", "products"])
  const byKey = Object.fromEntries(live.items.map((c) => [c.key, c.count]))
  assert.equal(byKey.imports_held, 2)
  assert.equal(byKey.writes_attention, 1)
  assert.equal(byKey.offer_errors, 1)
  assert.equal(byKey.acceptance_waiting, 1)
  assert.equal(byKey.returns_open, 1)
})
