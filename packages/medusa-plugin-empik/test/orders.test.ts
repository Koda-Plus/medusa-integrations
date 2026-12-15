import { test } from "node:test"
import assert from "node:assert/strict"
import { claimImport, finishImport, ignoreOrder, mergeWrites, releaseStale, retryImport } from "../src/modules/empik/lib/import-claim.ts"
import {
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
  invoiceName,
  invoiceForm,
  isPaid,
  shrunkLines,
  takenUnits,
  mergeReturn,
  nextWrite,
  parseOrder,
  parseReturn,
  rowOf,
  toMedusaOrder,
  trackingOf,
  writeAgainst,
  type EmpikOrder,
  type EmpikWrites,
  type ImportRow,
  type StoredLine,
} from "../src/modules/empik/lib/order-input.ts"
import { errorText } from "../src/workflows/empik/runtime.ts"
import { orderScope } from "../src/modules/empik/lib/store.ts"
import { armRefusal, writerState, type WriterRow } from "../src/modules/empik/lib/writers.ts"

/* The shape of a locker order on Empik: the point code stands in the last name of the shipping address. */
const RAW = {
  order_id: "40100000000001-A",
  commercial_id: "40100000000001",
  order_state: "SHIPPING",
  currency_iso_code: "PLN",
  order_tax_mode: "TAX_INCLUDED",
  price: 59.98,
  shipping_price: 9.99,
  total_price: 69.97,
  payment_workflow: "PAY_ON_ACCEPTANCE",
  shipping_type_code: "PACKSTATION",
  shipping_type_label: "Paczkomaty InPost",
  customer_notification_email: "relay@example.com",
  customer: {
    firstname: "Jan",
    lastname: "Testowy",
    billing_address: { firstname: "Jan", lastname: "Testowy", street_1: "Przykładowa 1", zip_code: "00001", city: "Warszawa", country: "Polska", country_iso_code: "POL", phone: "500000000" },
    shipping_address: { firstname: "Jan", lastname: "Paczkomat WAW01APP", street_1: "Przykładowa 5", zip_code: "00-002", city: "Warszawa", country: "Polska", country_iso_code: "POL" },
  },
  order_additional_fields: [
    { code: "delivery-point-name", value: "WAW01APP" },
    { code: "customer-email", value: "jan@example.com" },
    { code: "nip", value: "1234567890" },
  ],
  order_lines: [
    { order_line_id: "L1", offer_sku: "SKU-1", product_title: "Kubek", quantity: 2, price_unit: 29.99, price: 59.98, order_line_state: "SHIPPING" },
    { order_line_id: "L2", offer_sku: "SKU-2", product_title: "Talerz", quantity: 1, price_unit: 10, price: 10, order_line_state: "REFUSED" },
  ],
}
const order = (p: Record<string, unknown> = {}) => parseOrder({ ...RAW, ...p }) as EmpikOrder
const ctx = { regionId: "reg_1", salesChannelId: "sc_1", currency: "pln", shippingOptionId: null, variants: new Map([["SKU-1", "variant_1"]]), demo: false }

test("order: a locker order becomes a Medusa order with the buyer as the recipient", () => {
  const b = toMedusaOrder(order(), ctx)
  assert.equal(b.ok, true)
  if (!b.ok) return
  assert.equal(b.order.shipping_address.last_name, "Testowy")
  assert.equal(b.order.shipping_address.country_code, "pl")
  assert.equal(b.order.shipping_address.phone, "500000000")
  assert.equal(b.order.billing_address.postal_code, "00-001")
  assert.equal(b.order.metadata.empik_pickup_point, "WAW01APP")
  assert.equal(b.order.metadata.marketplace_order_ref, "empik:40100000000001-A")
  assert.equal(b.order.metadata.empik_invoice_nip, "1234567890")
  assert.equal(b.email, "jan@example.com")
  assert.equal(b.order.items.length, 1)
  assert.equal(b.order.items[0].unit_price, 29.99)
  assert.equal(b.total, 69.97)
  assert.equal(b.order.no_notification, true)
})

test("order: the stored row holds no personal data", () => {
  const text = JSON.stringify(rowOf(order()))
  for (const secret of ["Testowy", "jan@example.com", "relay@example.com", "500000000", "1234567890", "Przykładowa"]) assert.equal(text.includes(secret), false, secret)
})

test("order: a discounted line keeps the total the buyer paid", () => {
  const b = toMedusaOrder(order({ order_lines: [{ order_line_id: "L1", offer_sku: "SKU-1", quantity: 3, price_unit: 10, price: 25, order_line_state: "SHIPPING" }], total_price: 34.99 }), ctx)
  assert.equal(b.ok && b.total, 34.99)
  assert.ok(b.ok && Math.abs(b.order.items[0].unit_price * 3 - 25) < 0.00001)
})

test("order: what cannot be imported safely is held with a reason", () => {
  const p = (x: Record<string, unknown>, c = ctx) => {
    const b = toMedusaOrder(order(x), c)
    return b.ok ? "ok" : b.problem
  }
  assert.equal(p({}, { ...ctx, variants: new Map<string, string>() }), "item_unmatched")
  assert.equal(p({ currency_iso_code: "EUR" }), "currency")
  assert.equal(p({ order_tax_mode: "TAX_EXCLUDED" }), "net_prices")
  assert.equal(p({ order_state: "WAITING_DEBIT" }), "not_ready")
  assert.equal(p({ customer: { lastname: "X" } }), "no_address")
  assert.equal(p({ order_lines: [] }), "no_items")
})

test("order: cash on delivery is not paid, a prepaid one is", () => {
  assert.equal(isPaid(order()), true)
  assert.equal(isPaid(order({ shipping_type_code: "COURIER_POD" })), false)
  assert.equal(isPaid(order({ payment_workflow: "PAY_ON_DELIVERY" })), false)
  assert.equal(isPaid(order({ payment_workflow: "PAY_ON_DUE_DATE", customer_debited_date: undefined })), false)
  assert.equal(isPaid(order({ payment_workflow: "PAY_ON_DUE_DATE", customer_debited_date: "2026-12-01T10:00:00Z" })), true)
})

test("first read: an order already being packed waits for a person, a dead one is left out", () => {
  assert.deepEqual(firstState("SHIPPING", true), { state: "held", problem: "before_start" })
  assert.deepEqual(firstState("SHIPPING", false), { state: "new", problem: null })
  assert.deepEqual(firstState("WAITING_ACCEPTANCE", true), { state: "new", problem: null })
  assert.deepEqual(firstState("SHIPPED", false), { state: "held", problem: "already_shipped" })
  assert.equal(firstState("RECEIVED", true).state, "ignored")
  assert.equal(firstState("CANCELED", false).state, "ignored")
})

const line = (sku: string | null, quantity = 1): StoredLine => ({ line_id: "L", sku, name: "x", quantity, unit_price: 1 })

test("acceptance: whole orders the store has, the rest waits; a person overrules", () => {
  assert.equal(acceptDecision([line("A", 2)], new Map([["A", 2]]), false).kind, "accept")
  assert.deepEqual(acceptDecision([line("A", 2), line("A", 1)], new Map([["A", 2]]), false), { kind: "ask", problem: "no_stock" })
  assert.deepEqual(acceptDecision([line("B")], new Map([["A", 2]]), false), { kind: "ask", problem: "item_unmatched" })
  assert.equal(acceptDecision([line("A", 9)], new Map([["A", null]]), false).kind, "accept")
  assert.equal(acceptDecision([line("B")], new Map(), true).kind, "accept")
  assert.equal(demandOf([{ lines: [line("A", 2)] }, { lines: [line("A", 3), line(null)] }]).get("A"), 5)
})

const row = (p: Partial<ImportRow> = {}): ImportRow => ({ id: "eord_1", empik_order_id: "1-A", state: "imported", empik_state: "SHIPPING", demo: false, medusa_order_id: "order_1", attempts: 1, import_next_at: null, lines: [], delivery: null, empik_writes: null, ...p })

test("import: only when Empik says ship it, never twice, never in the other mode", () => {
  const d = (p: Partial<ImportRow>) => {
    const x = importDecision(row({ state: "new", medusa_order_id: null, attempts: 0, ...p }), { demo: false, now: 1000 })
    return x.kind === "import" ? "import" : x.reason
  }
  assert.equal(d({}), "import")
  assert.equal(d({ empik_state: "WAITING_DEBIT_PAYMENT" }), "status")
  assert.equal(d({ demo: true }), "mode")
  assert.equal(d({ state: "imported" }), "done")
  assert.equal(d({ state: "held" }), "held")
  assert.equal(d({ state: "failed", attempts: 5 }), "exhausted")
  assert.equal(d({ state: "failed", attempts: 1, import_next_at: new Date(2000) }), "backoff")
})

const shipment = { tracking: "6200", carrier_code: "paczkomatyinpost", carrier_name: null, queued_at: "t" }

test("writes: the parcel number, then shipped; a cancellation wins; nothing after Empik cancelled", () => {
  assert.equal(nextWrite(row()), null)
  let r = row({ empik_writes: { shipment } })
  assert.deepEqual(nextWrite(r), { kind: "tracking", body: { carrier_code: "paczkomatyinpost", tracking_number: "6200" } })
  r = { ...r, empik_writes: afterWrite(r.empik_writes, "tracking", "t1") }
  assert.deepEqual(nextWrite(r), { kind: "ship" })
  r = { ...r, empik_writes: afterWrite(r.empik_writes, "ship", "t2") }
  assert.equal(nextWrite(r), null)
  assert.equal(nextWrite(row({ empik_writes: { shipment: { ...shipment, tracking: null } } }))?.kind, "no_tracking")
  assert.equal(nextWrite(row({ empik_writes: { shipment, cancel: { queued_at: "t" } } }))?.kind, "cancel")
  assert.equal(nextWrite(row({ empik_writes: { shipment, canceled_by_empik_at: "t" } })), null)
})

test("writes: a step Empik already took is not sent again, one it cannot take is not tried", () => {
  assert.equal(writeAgainst("ship", "SHIPPED"), "done")
  assert.equal(writeAgainst("cancel", "CANCELED"), "done")
  assert.equal(writeAgainst("cancel", "SHIPPED"), "impossible")
  assert.equal(writeAgainst("ship", "CANCELED"), "impossible")
  assert.equal(writeAgainst("tracking", "SHIPPING"), "send")
  let w: EmpikWrites = {}
  for (let i = 0; i < 5; i++) w = afterWriteFailure(w, "no", "t", true)
  assert.equal(nextWrite(row({ empik_writes: { ...w, shipment } })), null)
  assert.match(String(w.attention), /refused this write 5 times/)
})

test("shipment: the carrier from the map, the name or the delivery type; a partial shipment waits", () => {
  assert.deepEqual(carrierOf({ providerId: "manual_manual", shippingCode: "COURIER" }, { manual_manual: "dpd" }), { code: "dpd", name: null })
  assert.equal(carrierOf({ providerId: "inpost_inpost", shippingCode: "PACKSTATION" }, {}).code, "paczkomatyinpost")
  assert.equal(carrierOf({ providerId: "inpost_inpost", shippingCode: "COURIER" }, {}).code, "inpostpaczkakurierska")
  assert.equal(carrierOf({ providerId: "groups_x", optionName: "Kurier UPS" }, {}).code, "ups")
  assert.deepEqual(carrierOf({ optionName: "Własny kierowca", shippingCode: "COURIER" }, {}), { code: null, name: "Własny kierowca" })
  assert.equal(fullyShipped([{ detail: { quantity: 2, shipped_quantity: 1 } }]), false)
  assert.equal(fullyShipped([{ detail: { quantity: 2, shipped_quantity: 2 } }]), true)
  assert.equal(trackingOf([{ created_at: "2026-01-01", labels: [{ tracking_number: "OLD" }] }, { created_at: "2026-01-02", canceled_at: "x", labels: [{ tracking_number: "GONE" }] }]), "OLD")
})

test("cancelled on Empik: the Medusa order goes too, unless something was fulfilled", () => {
  assert.equal(cancelDecision("CANCELED", { status: "pending", fulfilled: false }).kind, "cancel")
  assert.equal(cancelDecision("CANCELED", { status: "pending", fulfilled: true }).kind, "attention")
  assert.equal(cancelDecision("CANCELED", { status: "canceled", fulfilled: false }).kind, "already")
  assert.equal(cancelDecision("SHIPPING", { status: "pending", fulfilled: false }).kind, "none")
})

test("returns and invoices: one entry per return, a refused file is not a success", () => {
  const r = parseReturn({ id: "r1", order_id: "1-A", state: "IN_PROGRESS", date_created: "2026-12-01", return_lines: [{ quantity: 2, reason_code: "X" }] })
  assert.ok(r)
  assert.equal(r.entry.quantity, 2)
  assert.equal(mergeReturn([{ ...r.entry, state: "WAITING_ACCEPTANCE" }], r.entry).length, 1)
  assert.equal(invoiceName("FV 1/12/2026 Łódź.pdf"), "FV-1-12-2026-Lodz.pdf")
  assert.equal(invoiceError({ errors_count: 1, order_documents: [{ errors: [{ message: "Too big" }] }] }), "Too big")
  assert.equal(invoiceError({ errors_count: 0, order_documents: [] }), null)
})

test("a part cancelled on Empik after the import is named", () => {
  const l = (line_id: string, quantity: number) => ({ line_id, sku: `SKU-${line_id}`, name: "x", quantity, unit_price: 1 })
  assert.equal(shrunkLines([l("1", 2), l("2", 1)], [l("1", 1)]), "SKU-1 x 1, SKU-2 x 1")
  assert.equal(shrunkLines([l("1", 2)], [l("1", 2)]), null)
  assert.equal(shrunkLines(null, [l("1", 2)]), null)
})

test("units of an order stuck halfway or shipped from the Empik panel stay taken", () => {
  const f = takenUnits() as { state: string[]; empik_state: string[] }
  assert.deepEqual(f.state, ["new", "importing", "held", "failed"])
  assert.ok(f.empik_state.includes("SHIPPED") && f.empik_state.includes("SHIPPING") && !f.empik_state.includes("CANCELED"))
  assert.ok(!("medusa_order_id" in f))
})

test("orders of another Empik account are out of sight, a shopId set later is not another one", () => {
  assert.deepEqual(orderScope({ demo: false, environment: "production", shopId: null }), { demo: false, account: { $like: "production%" } })
  assert.deepEqual(orderScope({ demo: false, environment: "production", shopId: "7" }), { demo: false, account: ["production/7", "production"] })
})

test("invoice upload: the JSON part is typed and has no file name", () => {
  const m = invoiceForm("FV-1.pdf", new TextEncoder().encode("%PDF-1"), "CUSTOMER_INVOICE")
  const text = new TextDecoder().decode(m.bytes)
  assert.match(text, /name="order_documents"\r\nContent-Type: application\/json\r\n\r\n\{"order_documents":\[\{"file_name":"FV-1.pdf","type_code":"CUSTOMER_INVOICE"\}\]\}\r\n--/)
  assert.match(text, /name="files"; filename="FV-1.pdf"\r\nContent-Type: application\/pdf\r\n\r\n%PDF-1\r\n--/)
  assert.ok(text.trimEnd().endsWith("--"))
  assert.ok(m.contentType.includes("boundary="))
})

test("claim: one statement takes the order, a half done import without an id is held", async () => {
  const seen: string[] = []
  const sql = { raw: async (s: string) => (seen.push(s), { rows: [{ id: "eord_1" }] }) }
  assert.equal(await claimImport(sql, "eord_1", { token: "tk", leaseUntil: new Date(1), now: new Date(0), maxAttempts: 5 }), true)
  assert.match(seen[0], /"state" = 'new' and "medusa_order_id" is null/)
  await finishImport(sql, "eord_1", "tk", { status: "imported", importedAt: new Date(2) })
  assert.match(seen[1], /"import_claim" = \?/)
  await releaseStale(sql, new Date(3))
  assert.match(seen[2], /when "medusa_order_id" is null then 'held'/)
  await mergeWrites(sql, "eord_1", { a: 1 }, { due: true })
  assert.match(seen[3], /\|\| \?::jsonb/)
  await retryImport(sql, "eord_1")
  assert.match(seen[4], /import_confirmed/)
  await ignoreOrder(sql, "eord_1")
  assert.match(seen[5], /"medusa_order_id" is null/)
})

test("writers: both switches, and a writer armed on staging does not write to production", () => {
  const armed = { id: "stock", armed: true, mode: "sandbox", tripped_at: null } as unknown as WriterRow
  const of = (allowed: boolean, mode: "sandbox" | "live", row: WriterRow | null) => writerState({ key: "stock", allowed, row, mode, hasKey: true, blocked: false })
  assert.equal(of(true, "sandbox", armed).effective, true)
  assert.equal(of(true, "live", armed).effective, false)
  assert.equal(of(false, "sandbox", armed).effective, false)
  assert.ok(armRefusal(of(false, "live", null)))
})

test("an error of a core workflow, a plain object, keeps its message", () => {
  assert.equal(errorText({ type: "not_allowed", message: "Some variant does not have the required inventory" }), "Some variant does not have the required inventory")
  assert.equal(errorText(new Error("x")), "x")
  assert.equal(errorText("y"), "y")
})
