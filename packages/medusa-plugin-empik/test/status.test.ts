import { test } from "node:test"
import assert from "node:assert/strict"
import { resolveOptions } from "../src/modules/empik/lib/options.ts"
import { parseCodes, parseShop } from "../src/modules/empik/lib/shop.ts"
import { apiHost, apiMode, buildStatus, checkConnection } from "../src/modules/empik/lib/store.ts"

const offers = { pending: 1, sending: 0, synced: 5, error: 2, inactive: 0, total: 8 }
const orders = { new: 0, importing: 0, imported: 3, held: 1, failed: 0, ignored: 0, total: 4 }

test("status: the API mode never says live without a key, demo wins, staging is named", () => {
  assert.equal(apiMode(resolveOptions({})), "missing_key")
  assert.equal(apiMode(resolveOptions({ apiKey: "k" })), "live")
  assert.equal(apiMode(resolveOptions({ apiKey: "k", environment: "staging" })), "sandbox")
  assert.equal(apiMode(resolveOptions({ apiKey: "k", demo: true })), "demo")
  assert.equal(apiMode(resolveOptions({ apiKey: "k", environment: "prod" })), "blocked")
})

test("connection: a rejected environment never falls back to production", async () => {
  const r = await checkConnection(resolveOptions({ apiKey: "staging-key-123", environment: "stg" }))
  assert.equal(!r.ok && r.error, "blocked")
})

test("status: the host is shown, the key and the custom field values never", () => {
  const s = buildStatus(resolveOptions({ apiKey: "secret-key-value-123", catalog: { additionalFields: { "gpsr-email": "a@example.com" } } }), { offers, orders, noCard: 1, returns: 0, waiting: 1, shopReasons: [], writers: [], lastCatalogRunAt: null, lastOrdersRunAt: null })
  assert.equal(JSON.stringify(s).includes("secret-key-value-123"), false)
  assert.equal(s.api.host, "marketplace.empik.com")
  assert.deepEqual(s.catalog.additionalFields, ["gpsr-email"])
  assert.equal(apiHost(resolveOptions({ demo: true })), "demo.empik.invalid")
})

test("shop: the account is read defensively, contact and tax data are not taken", () => {
  assert.deepEqual(parseShop({ shop_id: 7, shop_name: " Sklep ", shop_state: "CLOSE", currency_iso_code: "PLN", contact_informations: { email: "x@example.com" } }), { id: "7", name: "Sklep", state: "CLOSE", open: false, currency: "PLN" })
  assert.equal(parseShop(null), null)
  assert.equal(parseShop({ shop_name: "x" }), null)
  assert.deepEqual(parseCodes({ carriers: [{ code: "dpd", label: "DPD" }, null, { label: "x" }] }, "carriers"), [{ code: "dpd", label: "DPD" }])
  assert.equal(parseCodes({}, "carriers"), null)
})

test("connection: demo answers the simulated shop, no key answers missing_key without the network", async () => {
  const demo = await checkConnection(resolveOptions({ demo: true, catalog: { logisticClass: "S" } }))
  assert.equal(demo.ok && demo.shop.name, "Koda Plus Demo")
  assert.equal(demo.ok && demo.logisticClassFound, true)
  const wrong = await checkConnection(resolveOptions({ demo: true, catalog: { logisticClass: "XXL" } }))
  assert.equal(wrong.ok && wrong.logisticClassFound, false)
  const none = await checkConnection(resolveOptions({}))
  assert.equal(!none.ok && none.error, "missing_key")
})
