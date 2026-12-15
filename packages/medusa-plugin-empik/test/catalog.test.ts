import { test } from "node:test"
import assert from "node:assert/strict"
import { demoEan, demoFetch, demoHasCard, demoState, maybeDemoOrder, resetDemoState } from "../src/modules/empik/lib/demo-empik.ts"
import { csvOf, importIdOf, parseCsv, parseReport, parseStatus } from "../src/modules/empik/lib/imports.ts"
import { buildOffer, duplicateSkus, offerBody, validEan, validSku, type CatalogVariant } from "../src/modules/empik/lib/offer-payload.ts"
import { attemptHash, cardKey, parseCards, parseRemoteOffer, planOffers, type OfferRowLite } from "../src/modules/empik/lib/offer-sync.ts"
import { missingCardsCsv } from "../src/modules/empik/lib/offers.ts"
import { resolveOptions } from "../src/modules/empik/lib/options.ts"
import { readCursor, writeCursor } from "../src/modules/empik/lib/run-lease.ts"
import { runDue } from "../src/modules/empik/lib/schedule.ts"

const o = resolveOptions({ catalog: { stockBuffer: 2, leadTimeDays: 1 } }).catalog
const variant = (p: Partial<CatalogVariant> = {}): CatalogVariant => ({ id: "variant_1", sku: "SKU-1", title: "M", ean: "5901234123457", manageInventory: true, productId: "prod_1", productTitle: "Koszulka", productStatus: "published", multiVariant: true, price: { amount: 129.99, taxInclusive: true }, available: 10, ...p })
const row = (p: Partial<OfferRowLite> = {}): OfferRowLite => ({ id: "eofr_1", key: "SKU-1", sku: "SKU-1", origin: null, listed: false, content_hash: null, price: null, quantity: null, refused_hash: null, retry_at: null, demo: false, ...p })
const at = { demo: false, now: 1_000_000 }

test("offer: the buffer and the units Empik buyers already took are held back, never below zero", () => {
  assert.equal(buildOffer(variant(), o).quantity, 8)
  assert.equal(buildOffer(variant(), o, new Map([["SKU-1", 3]])).quantity, 5)
  assert.equal(buildOffer(variant({ available: 1 }), o).quantity, 0)
  assert.equal(buildOffer(variant({ productStatus: "draft" }), o).quantity, 0)
})

test("offer: what is missing is named, not guessed", () => {
  assert.deepEqual(buildOffer(variant({ sku: null }), o).problems, ["no_sku"])
  assert.deepEqual(buildOffer(variant({ ean: "5901234123458" }), o).problems, ["bad_ean"])
  assert.deepEqual(buildOffer(variant({ price: { amount: 100, taxInclusive: false } }), o).problems, ["net_price"])
  assert.deepEqual(buildOffer(variant({ available: undefined }), o).problems, ["no_stock_info"])
  const b = buildOffer(variant(), o, new Map(), duplicateSkus([variant(), variant({ id: "variant_2" })]))
  assert.deepEqual(b.problems, ["duplicate_sku"])
  assert.equal(b.key, "variant:variant_1")
  assert.equal(validEan("036000291452"), true)
  assert.equal(validSku("a;b"), false)
  assert.equal(validSku("x".repeat(41)), false)
})

test("offer: the whole body goes every time, with a quantity", () => {
  const b = buildOffer(variant(), o)
  assert.deepEqual(offerBody("SKU-1", b.content, { price: 129.99, quantity: 8 }), { shop_sku: "SKU-1", product_id: "5901234123457", product_id_type: "EAN", state_code: "11", price: 129.99, quantity: 8, update_delete: "update", leadtime_to_ship: 1 })
})

test("plan: a new variant is created, one with a problem or without units is not", () => {
  assert.equal(planOffers([row()], [buildOffer(variant(), o)], at).offers.length, 1)
  assert.equal(planOffers([row()], [buildOffer(variant({ available: 0 }), o)], at).offers.length, 0)
  assert.equal(planOffers([row()], [buildOffer(variant({ price: null }), o)], at).offers.length, 0)
})

test("plan: an adopted offer only ever gets quantity and price", () => {
  const p = planOffers([row({ listed: true, origin: "adopted", quantity: 1, price: 99 })], [buildOffer(variant(), o)], at)
  assert.equal(p.offers.length, 0)
  assert.deepEqual(p.stock, [{ rowId: "eofr_1", sku: "SKU-1", quantity: 8 }])
  assert.deepEqual(p.prices, [{ rowId: "eofr_1", sku: "SKU-1", price: 129.99 }])
})

test("plan: nothing changed, nothing sent; a content change sends the whole offer once", () => {
  const b = buildOffer(variant(), o)
  const same = row({ listed: true, origin: "plugin", quantity: 8, price: 129.99, content_hash: b.contentHash })
  const p = planOffers([same], [b], at)
  assert.deepEqual([p.offers, p.stock, p.prices], [[], [], []])
  const q = planOffers([{ ...same, content_hash: "old", quantity: 1 }], [b], at)
  assert.deepEqual([q.offers.length, q.stock.length, q.prices.length], [1, 0, 0])
})

test("plan: a listed variant that got a problem, or left the channel, goes to zero; a missing EAN does not matter then", () => {
  const listed = row({ listed: true, origin: "adopted", quantity: 5, price: 129.99 })
  assert.equal(planOffers([listed], [buildOffer(variant({ price: null }), o)], at).stock[0].quantity, 0)
  assert.equal(planOffers([listed], [], at).stock[0].quantity, 0)
  assert.equal(planOffers([listed], [buildOffer(variant({ ean: null }), o)], at).stock[0].quantity, 8)
})

test("plan: while a whole-offer file is worked through only a lower quantity goes past it", () => {
  const b = buildOffer(variant(), o)
  const listed = row({ listed: true, origin: "plugin", quantity: 10, price: 100, content_hash: "old" })
  const p = planOffers([listed], [b], { ...at, busy: new Map([["eofr_1", 10]]) })
  assert.deepEqual([p.offers.length, p.prices.length, p.stock.map((l) => l.quantity)], [0, 0, [8]])
  assert.equal(planOffers([{ ...listed, quantity: 5 }], [b], { ...at, busy: new Map([["eofr_1", 10]]) }).stock.length, 1, "8 is less than the 10 in the file")
  assert.equal(planOffers([{ ...listed, quantity: 8 }], [b], { ...at, busy: new Map([["eofr_1", 10]]) }).stock.length, 0, "sent already")
  assert.equal(planOffers([{ ...listed, quantity: 5 }], [b], { ...at, busy: new Map([["eofr_1", 6]]) }).stock.length, 0, "more units wait")
  assert.equal(planOffers([row()], [b], { ...at, busy: new Map([["eofr_1", 8]]) }).offers.length, 0)
})

test("plan: a row of another mode is never touched, a refused value waits for its pause", () => {
  const b = buildOffer(variant(), o)
  assert.equal(planOffers([row({ demo: true, listed: true, quantity: 1 })], [b], at).stock.length, 0)
  const refused = row({ listed: true, origin: "adopted", price: 129.99, quantity: 1, refused_hash: attemptHash("stock", { quantity: 8 }), retry_at: new Date(2_000_000) })
  const p = planOffers([refused], [b], at)
  assert.deepEqual([p.stock.length, p.paused], [0, 1])
  assert.equal(planOffers([refused], [b], { ...at, now: 3_000_000 }).stock.length, 1)
  assert.equal(planOffers([refused], [buildOffer(variant({ available: 9 }), o)], at).stock.length, 1)
})

test("imports: complete with errors is not a success, an unknown status waits", () => {
  assert.deepEqual(parseStatus("stock", { status: "COMPLETE", lines_in_error: 2, has_error_report: true }), { kind: "done", errors: 2, report: true })
  assert.deepEqual(parseStatus("stock", { status: "COMPLETE", has_error_report: true }), { kind: "done", errors: 1, report: true }, "a report without a count is not a success")
  assert.equal(parseStatus("stock", { status: "SOMETHING_NEW" }).kind, "pending")
  assert.equal(parseStatus("prices", { data: [] }).kind, "pending")
  assert.equal(parseStatus("prices", { data: [{ status: "REJECTED", reason_status: "header" }] }).kind, "dead")
  assert.equal(importIdOf({ import_id: 12 }), "12")
  assert.equal(importIdOf({}), null)
})

test("imports: both error report shapes name the refused SKUs", () => {
  assert.deepEqual([...parseReport('"sku";"error-line";"error-message"\n"A;1";"2";"Say ""no"""\n')], [["A;1", 'Say "no"']])
  assert.deepEqual([...parseReport("line-number;errors;offer-sku;quantity\r\n2;The offer does not exist;B;5\r\n")], [["B", "The offer does not exist"]])
  assert.deepEqual(parseCsv(""), [])
  assert.equal(csvOf("prices", [{ row_id: "x", sku: "A", price: 10.5 }]), "offer-sku;price\nA;10.50\n")
})

test("remote offers: the regular price counts, not a running discount", () => {
  const r = parseRemoteOffer({ shop_sku: "A", offer_id: 5, active: false, inactivity_reasons: ["ZERO_QUANTITY"], price: 80, quantity: 0, all_prices: [{ price: 80, unit_origin_price: 100, unit_discount_price: 80 }] })
  assert.equal(r?.price, 100)
  assert.deepEqual(r?.inactivity, ["ZERO_QUANTITY"])
  assert.equal(parseRemoteOffer({ offer_id: 1 }), null)
  assert.equal(parseCards({ products: [{ product_id: "0036000291452" }] }).has(cardKey("036000291452")), true)
})

test("cursor: every account has its own, so a look at staging does not lose the place of production", async () => {
  const stored = new Map<unknown, unknown>()
  const sql = { raw: async (s: string, b: readonly unknown[] = []) => (s.startsWith("select") ? { rows: stored.has(b[0]) ? [{ cursor: stored.get(b[0]) }] : [] } : (stored.set(b[0], b[1]), { rows: [] })) }
  await writeCursor(sql, "orders-run", "staging", "2026-12-01T00:00:00.000Z")
  assert.equal(await readCursor(sql, "orders-run", "staging"), "2026-12-01T00:00:00.000Z")
  assert.equal(await readCursor(sql, "orders-run", "production"), null)
})

test("schedule: first, interval, change", () => {
  assert.deepEqual(runDue(0, null, 15, null), { due: true, trigger: "first" })
  assert.equal(runDue(5 * 60_000, 0, 15, null).due, false)
  assert.deepEqual(runDue(5 * 60_000, 0, 15, 60_000), { due: true, trigger: "change" })
  assert.deepEqual(runDue(15 * 60_000, 0, 15, null), { due: true, trigger: "schedule" })
})

test("missing cards: a title never becomes a spreadsheet formula", () => {
  assert.equal(missingCardsCsv([{ sku: "A", ean: "1", title: '=cmd "x"' }]), '﻿"sku";"ean";"title"\r\n"A";"1";"\'=cmd ""x"""\r\n')
})

test("demo: made-up EANs are valid, the simulated shop refuses what has no card", async () => {
  assert.equal(validEan(demoEan("variant_x")), true)
  resetDemoState()
  const state = demoState()
  const fetch = demoFetch(state, () => 10_000_000)
  const eans = Array.from({ length: 60 }, (_, i) => demoEan(`v${i}`))
  const yes = eans.find(demoHasCard) as string
  const no = eans.find((e) => !demoHasCard(e)) as string
  const call = async (method: string, path: string, body?: string) => JSON.parse(await (await fetch(`https://demo.empik.invalid${path}`, { method, headers: { Authorization: "k" }, body })).text())
  const { import_id } = await call("POST", "/api/offers", JSON.stringify({ offers: [{ shop_sku: "A", product_id: yes, price: 10, quantity: 3 }, { shop_sku: "B", product_id: no, price: 10, quantity: 3 }] }))
  assert.equal((await call("GET", `/api/offers/imports/${import_id}`)).lines_in_error, 1)
  assert.equal(state.offers.size, 1)
  assert.ok(maybeDemoOrder(state, 10_000_000))
  assert.equal(maybeDemoOrder(state, 10_000_001), null)
  resetDemoState()
})

test("demo: the order before the newest one is delivered and comes back", async () => {
  resetDemoState()
  const state = demoState()
  state.offers.set("A", { shop_sku: "A", offer_id: 1, ean: "x", price: 10, quantity: 5 })
  const first = maybeDemoOrder(state, 1_800_000_000_000)
  assert.ok(first)
  state.orders.set(String(first.order_id), { ...first, order_state: "SHIPPING" })
  const returns = async () => JSON.parse(await (await demoFetch(state)("https://demo.empik.invalid/api/returns", { method: "GET", headers: { Authorization: "k" } })).text()).data
  assert.equal((await returns()).length, 0)
  assert.ok(maybeDemoOrder(state, 1_800_002_000_000))
  assert.equal(state.orders.get(String(first.order_id))?.order_state, "RECEIVED")
  assert.equal((await returns())[0].order_id, first.order_id)
  resetDemoState()
})
