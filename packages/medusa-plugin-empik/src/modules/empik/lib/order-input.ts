/**
 * EMPIK ORDERS: pure decisions, zero runtime imports.
 *
 *   parseOrder      an Empik order read defensively
 *   rowOf           the `empik_order` columns of it, WITHOUT personal data
 *   firstState      what happens to an order seen for the first time
 *   acceptDecision  may the order be accepted for the store
 *   importDecision  is this stored order imported now, and if not, why
 *   toMedusaOrder   the Medusa draft built from a fresh read of the order
 *                   (the address, e-mail and phone live only in Medusa)
 *   nextWrite       the next thing Empik should learn about an order
 *   cancelDecision  what a cancellation on Empik does to the Medusa order
 *
 * Empik money is in major units (129.99), gross, like Medusa's.
 *
 * THE LIFE OF AN EMPIK ORDER: WAITING_ACCEPTANCE (the shop decides), then
 * WAITING_DEBIT and WAITING_DEBIT_PAYMENT (the buyer is charged), SHIPPING
 * (paid or cash on delivery, the address is there: the import), SHIPPED,
 * TO_COLLECT, RECEIVED, CLOSED. Or REFUSED, or CANCELED.
 */

export const IMPORT_MAX_ATTEMPTS = 5
export const IMPORT_LEASE_MS = 10 * 60_000
/** Pauses before attempt 2, 3, 4, 5. */
export const IMPORT_BACKOFF_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000]
export const WRITE_MAX_ATTEMPTS = 5

export const ACCEPTANCE_STATE = "WAITING_ACCEPTANCE"
export const READY_STATE = "SHIPPING"
/** Bought, not in Medusa yet: these units are taken. */
export const OPEN_STATES: readonly string[] = ["STAGING", ACCEPTANCE_STATE, "WAITING_DEBIT", "WAITING_DEBIT_PAYMENT", READY_STATE]
export const SHIPPED_STATES: readonly string[] = ["SHIPPED", "TO_COLLECT", "RECEIVED", "CLOSED"]
export const DEAD_STATES: readonly string[] = ["REFUSED", "CANCELED"]

export interface EmpikAddress {
  firstname?: string
  lastname?: string
  company?: string
  street_1?: string
  street_2?: string
  zip_code?: string
  city?: string
  country?: string
  country_iso_code?: string
  phone?: string
  additional_info?: string
}

export interface EmpikOrderLine {
  id: string
  sku: string | null
  title: string
  quantity: number
  /** What the buyer pays for the line, without shipping. */
  price: number
  unitPrice: number
  state: string | null
}

export interface EmpikOrder {
  id: string
  commercialId: string | null
  state: string | null
  currency: string
  taxExcluded: boolean
  total: number
  shippingPrice: number
  debitedAt: string | null
  cod: boolean
  /** The buyer pays later (on an invoice, after the shipment) and has not been charged yet. */
  unpaid: boolean
  shippingCode: string | null
  shippingLabel: string
  /** The parcel locker or pickup point code. */
  point: string | null
  carrierCode: string | null
  tracking: string | null
  customer: { firstname: string | null; lastname: string | null }
  shipping: EmpikAddress | null
  billing: EmpikAddress | null
  nip: string | null
  email: string | null
  lines: EmpikOrderLine[]
  created: string | null
  updated: string | null
  shipBy: string | null
}

const str = (v: unknown, max = 500): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : typeof v === "number" && Number.isFinite(v) ? String(v) : null)
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : 0)
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v : []).map(obj).filter((x): x is Record<string, unknown> => x !== null)
const cents = (v: number): number => Math.round(v * 100) / 100

const ADDRESS_KEYS = ["firstname", "lastname", "company", "street_1", "street_2", "zip_code", "city", "country", "country_iso_code", "phone", "additional_info"] as const

function address(v: unknown): EmpikAddress | null {
  const a = obj(v)
  if (!a) return null
  const out: EmpikAddress = {}
  for (const k of ADDRESS_KEYS) {
    const s = str(a[k], 200)
    if (s) out[k] = s
  }
  return Object.keys(out).length > 0 ? out : null
}

/** An Empik order, or null when the answer is not one. */
export function parseOrder(raw: unknown): EmpikOrder | null {
  const o = obj(raw)
  const id = str(o?.order_id, 100)
  if (!o || !id) return null
  const customer = obj(o.customer) ?? {}
  const org = obj(customer.organization)
  const fields = new Map(list(o.order_additional_fields).map((f) => [String(f.code ?? "").toLowerCase(), str(f.value, 200)]))
  const code = str(o.shipping_type_code, 100)
  const payment = `${str(o.payment_workflow) ?? ""} ${str(o.payment_type) ?? ""}`
  return {
    id,
    commercialId: str(o.commercial_id, 100),
    state: str(o.order_state, 50),
    currency: (str(o.currency_iso_code, 3) ?? "PLN").toLowerCase(),
    taxExcluded: o.order_tax_mode === "TAX_EXCLUDED",
    total: cents(num(o.total_price)),
    shippingPrice: cents(num(o.shipping_price)),
    debitedAt: str(o.customer_debited_date, 40),
    cod: /PAY_ON_DELIVERY|pobrani/i.test(payment) || /_POD$/i.test(code ?? ""),
    unpaid: !str(o.customer_debited_date, 40) && /PAY_ON_DUE_DATE|PAY_ON_SHIPMENT|NO_CUSTOMER_PAYMENT_CONFIRMATION/.test(payment),
    shippingCode: code,
    shippingLabel: str(o.shipping_type_label, 200) ?? code ?? "Empik",
    point: fields.get("delivery-point-name") ?? str(o.shipping_pudo_id, 100) ?? fields.get("pni") ?? null,
    carrierCode: str(o.shipping_carrier_code, 100),
    tracking: str(o.shipping_tracking, 100),
    customer: { firstname: str(customer.firstname, 200), lastname: str(customer.lastname, 200) },
    shipping: address(customer.shipping_address),
    billing: address(customer.billing_address),
    nip: fields.get("nip") ?? str(org?.tax_identification_number, 50),
    /* The buyer's own address when Empik gives it, else the relay address. */
    email: fields.get("customer-email") ?? str(o.customer_notification_email, 200),
    lines: list(o.order_lines).map((l) => {
      const quantity = Math.max(0, Math.round(num(l.quantity)))
      const unit = num(l.price_unit)
      return {
        id: str(l.order_line_id, 100) ?? "",
        sku: str(l.offer_sku, 200),
        title: str(l.product_title, 200) ?? str(l.offer_sku, 200) ?? "Empik",
        quantity,
        price: cents(l.price === undefined || l.price === null ? unit * quantity : num(l.price)),
        unitPrice: unit,
        state: str(l.order_line_state, 50),
      }
    }),
    created: str(o.created_date, 40),
    updated: str(o.last_updated_date, 40),
    shipBy: str(o.shipping_deadline, 40),
  }
}

/** The lines the buyer still gets. */
export function liveLines(o: Pick<EmpikOrder, "lines">): EmpikOrderLine[] {
  return o.lines.filter((l) => l.quantity > 0 && !DEAD_STATES.includes(l.state ?? ""))
}

/**
 * The stored orders whose units the store may not have set aside: everything
 * not imported and not left out. An order stuck with a Medusa draft is one of
 * them (a draft reserves nothing), and so is one shipped from the Empik panel
 * before the import.
 */
export function takenUnits(): Record<string, unknown> {
  return { state: ["new", "importing", "held", "failed"], empik_state: [...OPEN_STATES, ...SHIPPED_STATES] }
}

/** Lines of an order already in Medusa that Empik made smaller or dropped, as text for a person; null when nothing shrank. */
export function shrunkLines(before: readonly StoredLine[] | null, after: readonly StoredLine[]): string | null {
  const now = new Map(after.map((l) => [l.line_id, l.quantity]))
  const gone = (before ?? []).flatMap((l) => {
    const less = l.quantity - (now.get(l.line_id) ?? 0)
    return less > 0 ? [`${l.sku ?? l.name} x ${less}`] : []
  })
  return gone.length > 0 ? gone.join(", ") : null
}

/** One line of an order as stored: what was bought, never who bought it. */
export interface StoredLine {
  line_id: string
  sku: string | null
  name: string
  quantity: number
  unit_price: number
}

/** One return of an order as stored, from `GET /api/returns`. */
export interface StoredReturn {
  id: string
  rma: string | null
  state: string
  reason: string | null
  quantity: number
  created_at: string | null
}

export const date = (v: string | null): Date | null => {
  const t = v ? Date.parse(v) : Number.NaN
  return Number.isFinite(t) ? new Date(t) : null
}

/** The columns of `empik_order` for an order. Personal data never reaches them. */
export function rowOf(o: EmpikOrder): Record<string, unknown> {
  /* A cancelled order keeps its lines, so a person still sees what it was. Its units count nowhere (takenUnits). */
  const lines = DEAD_STATES.includes(o.state ?? "") ? o.lines.filter((l) => l.quantity > 0) : liveLines(o)
  return {
    empik_order_id: o.id,
    empik_state: o.state,
    total: { amount: o.total, currency_code: o.currency },
    items: lines.reduce((a, l) => a + l.quantity, 0),
    lines: lines.map((l): StoredLine => ({ line_id: l.id, sku: l.sku, name: l.title, quantity: l.quantity, unit_price: l.unitPrice })),
    delivery: { name: o.shippingLabel, code: o.shippingCode, price: o.shippingPrice, cod: o.cod, point: o.point },
    ordered_at: date(o.created),
    ship_by: date(o.shipBy),
    empik_updated_at: date(o.updated),
  }
}

/** The plugin state of an `empik_order` row (`state` column). */
export type ImportState = "new" | "importing" | "imported" | "held" | "failed" | "ignored"

/** Problems that hold an order although nothing is wrong with it: a person says whether the store takes it. */
export const ASK_PROBLEMS = ["before_start", "already_shipped"] as const

/**
 * An order seen for the first time, or one not imported yet whose Empik
 * state moved on:
 *
 *   - dead on Empik: left out;
 *   - already being packed at the very first read: somebody may have put it
 *     into the store by hand, so a person decides (no second order);
 *   - shipped before the import (from the Empik panel): a person decides,
 *     the stock in Medusa never heard of it.
 */
export function firstState(empikState: string | null, firstRead: boolean): { state: ImportState; problem: (typeof ASK_PROBLEMS)[number] | null } {
  if (DEAD_STATES.includes(empikState ?? "")) return { state: "ignored", problem: null }
  if (SHIPPED_STATES.includes(empikState ?? "")) return firstRead ? { state: "ignored", problem: null } : { state: "held", problem: "already_shipped" }
  if (firstRead && empikState === READY_STATE) return { state: "held", problem: "before_start" }
  return { state: "new", problem: null }
}

export interface ImportRow {
  id: string
  empik_order_id: string
  state: ImportState
  empik_state: string | null
  demo: boolean
  medusa_order_id: string | null
  attempts: number
  import_next_at: Date | string | null
  lines: StoredLine[] | null
  delivery: { name?: string; code?: string | null; price?: number; cod?: boolean; point?: string | null } | null
  empik_writes: EmpikWrites | null
}

export type ImportSkip = "mode" | "done" | "busy" | "held" | "ignored" | "status" | "backoff" | "exhausted"

/** Imported once Empik says "ship it"; a person's retry also takes one shipped from the Empik panel. */
export function importDecision(row: ImportRow, ctx: { demo: boolean; now: number }): { kind: "import" } | { kind: "skip"; reason: ImportSkip } {
  if (row.demo !== ctx.demo) return { kind: "skip", reason: "mode" }
  if (row.state === "imported") return { kind: "skip", reason: "done" }
  if (row.state === "importing") return { kind: "skip", reason: "busy" }
  if (row.state === "held") return { kind: "skip", reason: "held" }
  if (row.state === "ignored") return { kind: "skip", reason: "ignored" }
  /* A draft an earlier attempt created is finished whatever the state is now. */
  if (!row.medusa_order_id && !importable(row.empik_state)) return { kind: "skip", reason: "status" }
  if (row.state === "failed") {
    if (row.attempts >= IMPORT_MAX_ATTEMPTS) return { kind: "skip", reason: "exhausted" }
    const at = row.import_next_at ? new Date(row.import_next_at).getTime() : 0
    if (at > ctx.now) return { kind: "skip", reason: "backoff" }
  }
  return { kind: "import" }
}

export function importable(empikState: string | null): boolean {
  return empikState === READY_STATE || SHIPPED_STATES.includes(empikState ?? "")
}

export function nextAttemptAt(attempts: number, now: number): Date | null {
  if (attempts >= IMPORT_MAX_ATTEMPTS) return null
  return new Date(now + IMPORT_BACKOFF_MS[Math.min(IMPORT_BACKOFF_MS.length - 1, Math.max(0, attempts - 1))])
}

/* ---- acceptance ------------------------------------------------------- */

/** Units per SKU of a set of orders. */
export function demandOf(orders: ReadonlyArray<{ lines: StoredLine[] | null }>): Map<string, number> {
  const out = new Map<string, number>()
  for (const o of orders) for (const l of o.lines ?? []) if (l.sku) out.set(l.sku, (out.get(l.sku) ?? 0) + l.quantity)
  return out
}

/**
 * Whole orders only: every line matches a variant and the store has the
 * units, or a person decides. `free` is what is left per SKU after orders
 * accepted before; `null` for a variant without managed stock.
 */
export function acceptDecision(lines: readonly StoredLine[], free: ReadonlyMap<string, number | null>, forced: boolean): { kind: "accept" } | { kind: "ask"; problem: "no_items" | "item_unmatched" | "no_stock" } {
  if (lines.length === 0) return { kind: "ask", problem: "no_items" }
  if (forced) return { kind: "accept" }
  if (lines.some((l) => !l.sku || !free.has(l.sku))) return { kind: "ask", problem: "item_unmatched" }
  for (const [sku, wanted] of demandOf([{ lines: [...lines] }])) {
    const have = free.get(sku)
    if (have !== null && have !== undefined && have < wanted) return { kind: "ask", problem: "no_stock" }
  }
  return { kind: "accept" }
}

export function acceptBody(lines: readonly EmpikOrderLine[]): Record<string, unknown> {
  return { order_lines: lines.map((l) => ({ id: l.id, accepted: true })) }
}

/* ---- the Medusa order ------------------------------------------------ */

export interface MedusaAddressInput {
  first_name?: string
  last_name?: string
  company?: string
  address_1?: string
  address_2?: string
  city?: string
  postal_code?: string
  country_code?: string
  phone?: string
}

export interface MedusaOrderInput {
  region_id: string
  sales_channel_id: string
  currency_code: string
  status: "draft"
  is_draft_order: true
  no_notification: true
  shipping_address: MedusaAddressInput
  billing_address: MedusaAddressInput
  items: Array<{
    variant_id: string
    title: string
    quantity: number
    unit_price: number
    is_tax_inclusive: true
    is_discountable: false
    requires_shipping: true
    metadata: Record<string, unknown>
  }>
  shipping_methods: Array<{ name: string; amount: number; is_tax_inclusive: true; shipping_option_id?: string; data: Record<string, unknown> }>
  metadata: Record<string, unknown>
}

export type BuildProblem = "no_items" | "item_unmatched" | "no_address" | "currency" | "net_prices" | "not_ready"

const t = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : undefined)

/** Polish postal codes as Medusa stores them (`54-202`); others as they are. */
export function postalCode(v: unknown, country: string | undefined): string | undefined {
  const s = t(v)
  if (!s) return undefined
  const digits = s.replace(/\D/g, "")
  return country === "pl" && /^\d{5}$/.test(digits) ? `${digits.slice(0, 2)}-${digits.slice(2)}` : s
}

function clean<T extends Record<string, unknown>>(o: T): T {
  for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === null || o[k] === "") delete o[k]
  return o
}

/* ISO 3166 alpha-3 to alpha-2 for Europe: Empik sends POL, Medusa wants pl. */
const ISO3: Record<string, string> = {
  POL: "pl", DEU: "de", CZE: "cz", SVK: "sk", LTU: "lt", LVA: "lv", EST: "ee", UKR: "ua", AUT: "at", BEL: "be", NLD: "nl", LUX: "lu", FRA: "fr", ITA: "it", ESP: "es", PRT: "pt",
  IRL: "ie", GBR: "gb", DNK: "dk", SWE: "se", NOR: "no", FIN: "fi", HUN: "hu", ROU: "ro", BGR: "bg", HRV: "hr", SVN: "si", GRC: "gr", CHE: "ch", CYP: "cy", MLT: "mt", ISL: "is",
}

/** The two-letter country of an address: the ISO code, else the name for Poland; undefined when nobody knows. */
export function countryOf(a: Pick<EmpikAddress, "country" | "country_iso_code">): string | undefined {
  const iso = a.country_iso_code?.toUpperCase()
  if (iso && ISO3[iso]) return ISO3[iso]
  if (iso && /^[A-Z]{2}$/.test(iso)) return iso.toLowerCase()
  const name = a.country?.toLowerCase()
  if (name && /^(polska|poland|pl)$/.test(name)) return "pl"
  return !iso && !name ? "pl" : undefined
}

export function medusaAddress(a: EmpikAddress | null, phone?: string): MedusaAddressInput | null {
  if (!a || !t(a.street_1) || !t(a.city)) return null
  const country = countryOf(a)
  if (!country) return null
  return clean({
    first_name: t(a.firstname),
    last_name: t(a.lastname),
    company: t(a.company),
    address_1: t(a.street_1),
    address_2: t([a.street_2, a.additional_info].filter(Boolean).join(", ")),
    city: t(a.city),
    postal_code: postalCode(a.zip_code, country),
    country_code: country,
    phone: t(a.phone) ?? phone,
  })
}

export const marketplaceRef = (empikOrderId: string) => `empik:${empikOrderId}`

/**
 * The unit price the Medusa item gets: Empik's own when it gives the line
 * total, else the line total spread over the units (a promotion on the
 * line), so the Medusa total is what the buyer paid.
 */
export function unitOf(l: Pick<EmpikOrderLine, "price" | "unitPrice" | "quantity">): number {
  if (Math.abs(l.unitPrice * l.quantity - l.price) < 0.005) return l.unitPrice
  return Math.round((l.price / l.quantity) * 1e6) / 1e6
}

/**
 * The Medusa draft for an Empik order. `variants` maps the SKUs of the
 * store to variant ids: a line whose SKU is not one of them holds the order.
 */
export function toMedusaOrder(
  order: EmpikOrder,
  ctx: { regionId: string; salesChannelId: string; currency: string; shippingOptionId: string | null; variants: ReadonlyMap<string, string>; demo: boolean },
): { ok: true; order: MedusaOrderInput; email: string | null; total: number } | { ok: false; problem: BuildProblem } {
  if (!importable(order.state)) return { ok: false, problem: "not_ready" }
  if (order.currency !== ctx.currency) return { ok: false, problem: "currency" }
  if (order.taxExcluded) return { ok: false, problem: "net_prices" }
  const lines = liveLines(order)
  if (lines.length === 0) return { ok: false, problem: "no_items" }
  if (lines.some((l) => !l.sku || !ctx.variants.has(l.sku))) return { ok: false, problem: "item_unmatched" }
  const shipping_address = medusaAddress(order.shipping)
  if (!shipping_address) return { ok: false, problem: "no_address" }
  /* For a pickup point Empik writes the point into the last name: the buyer is the recipient. */
  const buyer = { first: t(order.customer.firstname) ?? t(order.billing?.firstname), last: t(order.customer.lastname) ?? t(order.billing?.lastname) }
  if (order.point && buyer.last && (!shipping_address.last_name || shipping_address.last_name.toUpperCase().includes(order.point.toUpperCase()))) {
    shipping_address.last_name = buyer.last
    if (buyer.first) shipping_address.first_name = buyer.first
  }
  shipping_address.phone ??= t(order.billing?.phone)
  const billing_address = medusaAddress(order.billing, shipping_address.phone) ?? { ...shipping_address }
  const items = lines.map((l) => ({
    variant_id: String(ctx.variants.get(String(l.sku))),
    title: l.title.slice(0, 200),
    quantity: l.quantity,
    /* The price the buyer paid on Empik, not the store's current one. */
    unit_price: unitOf(l),
    is_tax_inclusive: true as const,
    is_discountable: false as const,
    requires_shipping: true as const,
    metadata: clean({ empik_line_id: l.id || undefined }),
  }))
  const out: MedusaOrderInput = {
    region_id: ctx.regionId,
    sales_channel_id: ctx.salesChannelId,
    currency_code: ctx.currency,
    status: "draft",
    is_draft_order: true,
    /* Empik talks to its buyer: Medusa sends nothing for this order. */
    no_notification: true,
    shipping_address,
    billing_address,
    items,
    shipping_methods: [
      {
        name: order.shippingLabel.slice(0, 200),
        amount: order.shippingPrice,
        is_tax_inclusive: true,
        ...(ctx.shippingOptionId ? { shipping_option_id: ctx.shippingOptionId } : {}),
        data: clean({ empik_shipping_type: order.shippingCode ?? undefined, empik_pickup_point: order.point ?? undefined, empik_cod: order.cod ? true : undefined }),
      },
    ],
    metadata: clean({
      marketplace_order_ref: marketplaceRef(order.id),
      empik_order_id: order.id,
      empik_pickup_point: order.point ?? undefined,
      empik_shipping_type: order.shippingCode ?? undefined,
      empik_invoice_nip: t(order.nip),
      empik_cod: order.cod ? true : undefined,
      empik_ship_by: order.shipBy ?? undefined,
      koda_demo: ctx.demo ? true : undefined,
    }),
  }
  const total = cents(lines.reduce((a, l) => a + l.price, 0) + order.shippingPrice)
  return { ok: true, order: out, email: order.email, total }
}

/** Paid at import: Empik charged the buyer before it said "ship it". Cash on delivery and a later payment stay open in Medusa. */
export function isPaid(order: Pick<EmpikOrder, "state" | "cod" | "unpaid">): boolean {
  return importable(order.state) && !order.cod && !order.unpaid
}

/* ---- what Empik learns -------------------------------------------------- */

/** Why a person must look at an imported order. The admin has the sentence in both languages. */
export const NOTES = ["no_tracking", "part_canceled", "total_differs", "cancel_fulfilled", "cancel_refused", "canceled_after_shipping", "shipped_after_cancel", "write_refused"] as const
export type Note = (typeof NOTES)[number]

/** `empik_writes.attention`: the note, then its detail (a SKU, an error of Empik) after a bar. */
export const noteOf = (note: Note, detail = ""): string => (detail ? `${note}|${detail.slice(0, 300)}` : note)

export interface EmpikShipment {
  tracking: string | null
  carrier_code: string | null
  carrier_name: string | null
  queued_at: string
  tracking_sent_at?: string | null
  sent_at?: string | null
}

/** `empik_order.empik_writes`: what was sent to Empik and what waits. ISO dates. */
export interface EmpikWrites {
  accepted_at?: string | null
  /** A person said: accept, whatever the stock says. */
  accept_forced?: boolean | null
  /** A person said: import it, whatever the plugin asked. */
  import_confirmed?: boolean | null
  shipment?: EmpikShipment | null
  cancel?: { queued_at: string; sent_at?: string | null } | null
  canceled_by_empik_at?: string | null
  invoice?: { file_name: string; sent_at: string } | null
  error?: string | null
  error_at?: string | null
  attempts?: number
  /** A person must look (a fulfilled order cancelled on Empik, a write that keeps failing). */
  attention?: string | null
}

export type NextWrite = { kind: "cancel" } | { kind: "no_tracking" } | { kind: "tracking"; body: Record<string, unknown> } | { kind: "ship" }

export function trackingBody(s: EmpikShipment): Record<string, unknown> {
  return s.carrier_code ? { carrier_code: s.carrier_code, tracking_number: s.tracking } : { carrier_name: s.carrier_name ?? "Kurier", tracking_number: s.tracking }
}

/**
 * The next write for an imported order, or null: a cancellation wins over a
 * shipment; a shipment is the parcel number first, then "shipped". Without
 * a parcel number the shipment waits for one.
 */
export function nextWrite(row: Pick<ImportRow, "state" | "medusa_order_id" | "empik_writes">): NextWrite | null {
  const w = row.empik_writes ?? {}
  if (row.state !== "imported" || !row.medusa_order_id) return null
  if ((w.attempts ?? 0) >= WRITE_MAX_ATTEMPTS || w.canceled_by_empik_at) return null
  if (w.cancel) return w.cancel.sent_at ? null : { kind: "cancel" }
  if (!w.shipment || w.shipment.sent_at) return null
  if (w.shipment.tracking_sent_at) return { kind: "ship" }
  if (!w.shipment.tracking) return { kind: "no_tracking" }
  return { kind: "tracking", body: trackingBody(w.shipment) }
}

/**
 * Whether Empik already is where the write leads (done before, by an
 * earlier run whose answer was lost or by a person in the panel), or can
 * no longer get there.
 */
export function writeAgainst(kind: "cancel" | "tracking" | "ship", empikState: string | null): "send" | "done" | "impossible" {
  const dead = DEAD_STATES.includes(empikState ?? "")
  const shipped = SHIPPED_STATES.includes(empikState ?? "")
  if (kind === "cancel") return dead ? "done" : shipped ? "impossible" : "send"
  if (dead) return "impossible"
  return shipped ? "done" : "send"
}

export function afterWrite(w: EmpikWrites | null, done: "cancel" | "tracking" | "ship", at: string): EmpikWrites {
  const next: EmpikWrites = { ...(w ?? {}), error: null, error_at: null, attempts: 0, attention: null }
  if (done === "tracking" && next.shipment) next.shipment = { ...next.shipment, tracking_sent_at: at }
  else if (done === "ship" && next.shipment) next.shipment = { ...next.shipment, sent_at: at }
  else if (done === "cancel" && next.cancel) next.cancel = { ...next.cancel, sent_at: at }
  return next
}

export function afterWriteFailure(w: EmpikWrites | null, message: string, at: string, countsAttempt: boolean): EmpikWrites {
  const attempts = (w?.attempts ?? 0) + (countsAttempt ? 1 : 0)
  return { ...(w ?? {}), error: message.slice(0, 500), error_at: at, attempts, attention: attempts >= WRITE_MAX_ATTEMPTS ? noteOf("write_refused", message) : (w?.attention ?? null) }
}

/** The keys of `after` that differ from `before` (removed keys as null): what a merge must write. */
export function writesPatch(before: EmpikWrites | null, after: EmpikWrites): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const b = (before ?? {}) as Record<string, unknown>
  const a = after as Record<string, unknown>
  for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) {
    if (JSON.stringify(b[k] ?? null) !== JSON.stringify(a[k] ?? null)) out[k] = a[k] ?? null
  }
  return out
}

const LOCKER = /^PACKSTATION/i

const CARRIER_WORDS: Array<[RegExp, string]> = [
  [/pocztex|poczta|polish.?post/i, "pocztex"],
  [/dhl/i, "dhl"],
  [/dpd/i, "dpd"],
  [/fedex/i, "fedex"],
  [/(^|[^a-z])gls([^a-z]|$)/i, "gls"],
  [/(^|[^a-z])ups([^a-z]|$)/i, "ups"],
  [/orlen/i, "ORLEN"],
]

const CARRIER_OF_TYPE: Array<[RegExp, string]> = [
  [LOCKER, "paczkomatyinpost"],
  [/^DPD/i, "dpd"],
  [/^GLS/i, "gls"],
  [/^ORLEN/i, "ORLEN"],
  [/^POST/i, "pocztex"],
]

/**
 * The carrier Empik gets: a code set in `orders.carrierMap` for the
 * fulfillment provider wins, then a word in the provider or shipping option
 * name, then the Empik delivery type, else the name as text.
 */
export function carrierOf(hints: { providerId?: string | null; optionName?: string | null; shippingCode?: string | null }, map: Readonly<Record<string, string>>): { code: string | null; name: string | null } {
  const own = hints.providerId ? map[hints.providerId] : undefined
  if (own) return { code: own, name: null }
  for (const text of [hints.providerId, hints.optionName]) {
    if (!text) continue
    if (/inpost|paczkomat/i.test(text)) return { code: LOCKER.test(hints.shippingCode ?? "") ? "paczkomatyinpost" : "inpostpaczkakurierska", name: null }
    for (const [re, code] of CARRIER_WORDS) if (re.test(text)) return { code, name: null }
  }
  for (const [re, code] of CARRIER_OF_TYPE) if (re.test(hints.shippingCode ?? "")) return { code, name: null }
  return { code: null, name: (hints.optionName ?? "Kurier").slice(0, 100) }
}

type FulfillmentLite = { created_at?: string | Date | null; canceled_at?: unknown; labels?: ReadonlyArray<{ tracking_number?: string | null } | null> | null } | null

/** The first parcel number of the live fulfillments, newest first. */
export function trackingOf(fulfillments: ReadonlyArray<FulfillmentLite>): string | null {
  const sorted = fulfillments.filter((f): f is NonNullable<FulfillmentLite> => Boolean(f) && !f?.canceled_at).sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
  for (const f of sorted) for (const l of f.labels ?? []) if (l?.tracking_number && l.tracking_number.trim()) return l.tracking_number.trim().slice(0, 100)
  return null
}

/** Empik ships an order as a whole: only when every item left the store. Unknown quantities count as shipped. */
export function fullyShipped(items: ReadonlyArray<{ detail?: { quantity?: unknown; shipped_quantity?: unknown } | null } | null>): boolean {
  return items.every((i) => {
    const d = i?.detail
    if (!d || d.shipped_quantity === undefined || d.shipped_quantity === null) return true
    return Number(d.shipped_quantity) >= Number(d.quantity ?? 0)
  })
}

export type CancelDecision = { kind: "cancel" } | { kind: "already" } | { kind: "attention"; reason: string } | { kind: "none" }

/** Empik cancelled an order: Medusa cancels its order unless something was shipped. */
export function cancelDecision(empikState: string | null, medusa: { status: string | null; fulfilled: boolean } | null): CancelDecision {
  if (!DEAD_STATES.includes(empikState ?? "") || !medusa) return { kind: "none" }
  if (medusa.status === "canceled") return { kind: "already" }
  if (medusa.fulfilled) return { kind: "attention", reason: noteOf("cancel_fulfilled") }
  return { kind: "cancel" }
}

/* ---- returns -------------------------------------------------------------- */

/** Returns a person has something to do with. */
export const OPEN_RETURN_STATES: readonly string[] = ["WAITING_ACCEPTANCE", "IN_PROGRESS", "RECEIVED"]

export function parseReturn(raw: unknown): { orderId: string; updated: string | null; entry: StoredReturn } | null {
  const r = obj(raw)
  const id = str(r?.id, 100)
  const orderId = str(r?.order_id, 100)
  const state = str(r?.state, 50)
  if (!r || !id || !orderId || !state) return null
  const lines = list(r.return_lines)
  return {
    orderId,
    updated: str(r.last_updated, 40),
    entry: { id, rma: str(r.rma, 100), state, reason: str(r.reason_code, 100) ?? str(lines[0]?.reason_code, 100), quantity: lines.reduce((a, l) => a + Math.max(0, Math.round(num(l.quantity))), 0), created_at: str(r.date_created, 40) },
  }
}

export function mergeReturn(have: readonly StoredReturn[] | null, entry: StoredReturn): StoredReturn[] {
  return [...(have ?? []).filter((r) => r.id !== entry.id), entry].sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")))
}

/* ---- invoices -------------------------------------------------------------- */

/** A multipart body already written out (empik-client.ts sends it as it is). */
export interface Multipart {
  contentType: string
  bytes: Uint8Array<ArrayBuffer>
}

/** A file name Empik takes: letters, digits, dot, dash, underscore, ending in .pdf. */
export function invoiceName(name: string): string {
  const base = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\.pdf$/i, "").replace(/ł/g, "l").replace(/Ł/g, "L").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "")
  return `${(base || "faktura").slice(0, 100)}.pdf`
}

/**
 * The upload written by hand: Empik wants the JSON part typed
 * `application/json` and without a file name, which `FormData` cannot do (a
 * text part has no type, a Blob always gets a name). `fileName` comes from
 * invoiceName, so it needs no escaping.
 */
export function invoiceForm(fileName: string, pdf: Uint8Array, typeCode: string): Multipart {
  const boundary = `koda-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  const text = new TextEncoder()
  const parts = [
    text.encode(`--${boundary}\r\nContent-Disposition: form-data; name="files"; filename="${fileName}"\r\nContent-Type: application/pdf\r\n\r\n`),
    pdf,
    text.encode(
      `\r\n--${boundary}\r\nContent-Disposition: form-data; name="order_documents"\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ order_documents: [{ file_name: fileName, type_code: typeCode }] })}\r\n--${boundary}--\r\n`,
    ),
  ]
  const bytes = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
  let at = 0
  for (const p of parts) {
    bytes.set(p, at)
    at += p.length
  }
  return { contentType: `multipart/form-data; boundary=${boundary}`, bytes }
}

/** The first error of an upload answer: 200 comes back also when the document was refused. */
export function invoiceError(body: unknown): string | null {
  const o = obj(body)
  if (!o) return null
  const errors = list(o.order_documents).flatMap((d) => list(d.errors).map((e) => str(e.message) ?? str(e.code) ?? "refused"))
  if (errors.length > 0) return errors.join("; ").slice(0, 400)
  return num(o.errors_count) > 0 ? "Empik refused the document" : null
}
