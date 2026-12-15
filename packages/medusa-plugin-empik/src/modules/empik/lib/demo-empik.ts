/**
 * DEMO MODE: the Empik Marketplace API simulated in the process, as a
 * `fetch` the client takes. The same client, the same barrier and the same
 * parsing run as in live mode; only the network is replaced. Nothing here
 * ever reaches Empik. The simulated shop lives in memory: a restart empties
 * it, and the next catalog run fills it again. A route not simulated
 * answers 501.
 */
import { createHash } from "node:crypto"
import type { FetchLike } from "./empik-client"
import { parseCsv } from "./imports"

export const DEMO_BASE_URL = "https://demo.empik.invalid"

export const DEMO_SHOP = { shop_id: 100001, shop_name: "Koda Plus Demo", shop_state: "OPEN", currency_iso_code: "PLN", channels: ["EMPIK"] } as const

type Json = Record<string, unknown>

interface DemoOffer {
  shop_sku: string
  offer_id: number
  ean: string
  price: number
  quantity: number
}

export interface DemoState {
  offers: Map<string, DemoOffer>
  orders: Map<string, Json>
  imports: Map<string, { status: string; errors: Array<{ sku: string; message: string }> }>
  documents: Array<{ id: number; order_id: string; file_name: string; type: string }>
  lastOrderAt: number
  seq: number
}

type StateHolder = typeof globalThis & { [k: symbol]: DemoState | undefined }
const STATE = Symbol.for("koda.empik.demo.state")

/** The simulated shop of this process (one per process, shared by every client). */
export function demoState(): DemoState {
  const holder = globalThis as StateHolder
  holder[STATE] ??= { offers: new Map(), orders: new Map(), imports: new Map(), documents: [], lastOrderAt: 0, seq: 0 }
  return holder[STATE]
}

export function resetDemoState(): void {
  ;(globalThis as StateHolder)[STATE] = undefined
}

/** A made-up EAN for a demo variant without one (prefix 20: in-store numbers, nobody's product). */
export function demoEan(seed: string): string {
  const n = BigInt(`0x${createHash("sha256").update(seed).digest("hex").slice(0, 12)}`) % 10_000_000_000n
  const body = `20${n.toString().padStart(10, "0")}`
  const sum = [...body].reverse().reduce((a, d, i) => a + Number(d) * (i % 2 === 0 ? 3 : 1), 0)
  return `${body}${(10 - (sum % 10)) % 10}`
}

/** One in ten EANs has no card, so the demo shows that case too. */
export const demoHasCard = (ean: string): boolean => !ean.endsWith("7")

function answer(status: number, body?: unknown) {
  const text = body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body)
  return { ok: status >= 200 && status < 300, status, headers: { get: (_name: string) => null }, text: async () => text }
}

const failure = (status: number, message: string, code?: string) => answer(status, { status, message, ...(code ? { code } : {}) })

function parseBody(body: string | FormData | Uint8Array | undefined): Json | null {
  if (typeof body !== "string" || !body) return null
  try {
    const v: unknown = JSON.parse(body)
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null
  } catch {
    return null
  }
}

/** A new demo order every 30 minutes at most (5 per process), from the simulated offers. */
export const DEMO_ORDER_EVERY_MS = 30 * 60_000
const DEMO_ORDER_LIMIT = 5

/* A buyer that cannot be anybody: example.com, a placeholder street. */
const BUYER_ADDRESS = { firstname: "Jan", lastname: "Testowy", street_1: "Przykładowa 1/2", zip_code: "00-001", city: "Warszawa", country: "Polska", country_iso_code: "POL", phone: "+48500000000" }

export function maybeDemoOrder(state: DemoState, now: number): Json | null {
  if (state.orders.size >= DEMO_ORDER_LIMIT || now - state.lastOrderAt < DEMO_ORDER_EVERY_MS) return null
  const active = [...state.offers.values()].filter((o) => o.quantity > 0)
  if (active.length === 0) return null
  const nth = state.orders.size
  const picked = [active[nth % active.length], active[(nth + 1) % active.length]].slice(0, Math.min(2, active.length))
  state.seq++
  /* The id carries the time: rows of an earlier process keep their own. */
  const id = `DEMO-${now.toString(36).toUpperCase()}${state.seq}-A`
  const locker = nth % 2 === 0
  const iso = new Date(now).toISOString()
  const lines = picked.map((o, i) => ({
    order_line_id: `${id}-${i + 1}`,
    offer_sku: o.shop_sku,
    offer_id: o.offer_id,
    product_title: o.shop_sku,
    quantity: 1,
    price_unit: o.price,
    price: o.price,
    order_line_state: "WAITING_ACCEPTANCE",
  }))
  for (const o of picked) o.quantity--
  const shipping = locker ? 10.99 : 14.99
  const order: Json = {
    order_id: id,
    commercial_id: id.slice(0, -2),
    order_state: "WAITING_ACCEPTANCE",
    currency_iso_code: "PLN",
    order_tax_mode: "TAX_INCLUDED",
    price: lines.reduce((a, l) => a + l.price, 0),
    shipping_price: shipping,
    total_price: Math.round((lines.reduce((a, l) => a + l.price, 0) + shipping) * 100) / 100,
    payment_workflow: "PAY_ON_ACCEPTANCE",
    shipping_type_code: locker ? "PACKSTATION" : "COURIER",
    shipping_type_label: locker ? "Paczkomat InPost" : "Kurier",
    created_date: iso,
    last_updated_date: iso,
    shipping_deadline: new Date(now + 2 * 86_400_000).toISOString(),
    customer: { customer_id: "demo", firstname: "Jan", lastname: "Testowy", billing_address: BUYER_ADDRESS, shipping_address: locker ? { ...BUYER_ADDRESS, lastname: "WAW01A", street_1: "Przykładowa 5" } : BUYER_ADDRESS },
    order_additional_fields: [{ code: "customer-email", type: "STRING", value: "kupujacy@example.com" }, ...(locker ? [{ code: "delivery-point-name", type: "STRING", value: "WAW01A" }] : [])],
    order_lines: lines,
  }
  /* Demo orders reserve no stock, so Medusa cannot ship them: the simulated courier delivers the previous ones. */
  for (const o of [...state.orders.values()]) if (o.order_state === "SHIPPING") moveOrder(state, o, "RECEIVED", now)
  state.orders.set(id, order)
  state.lastOrderAt = now
  return order
}

function newImport(state: DemoState, errors: Array<{ sku: string; message: string }>): string {
  state.seq++
  const id = String(9000 + state.seq)
  state.imports.set(id, { status: "COMPLETE", errors })
  return id
}

function moveOrder(state: DemoState, order: Json, to: string, now: number, extra: Json = {}): void {
  const lines = (order.order_lines as Json[]).map((l) => ({ ...l, order_line_state: to }))
  state.orders.set(String(order.order_id), { ...order, ...extra, order_state: to, order_lines: lines, last_updated_date: new Date(now).toISOString() })
}

export function demoFetch(state: DemoState = demoState(), now: () => number = Date.now): FetchLike {
  return async (url, init) => {
    const u = new URL(url)
    const path = decodeURIComponent(u.pathname)
    const q = u.searchParams
    if (!init.headers.Authorization) return failure(401, "Unauthorized")
    const page = <T>(all: T[]): T[] => all.slice(Number(q.get("offset") ?? 0), Number(q.get("offset") ?? 0) + Number(q.get("max") ?? 10))

    if (init.method === "GET") {
      if (path === "/api/account") return answer(200, DEMO_SHOP)
      if (path === "/api/shipping/carriers") return answer(200, { carriers: [["paczkomatyinpost", "Paczkomaty InPost"], ["inpostpaczkakurierska", "InPost Kurier"], ["dpd", "DPD"], ["dhl", "DHL"], ["gls", "GLS"], ["pocztex", "Pocztex"], ["ORLEN", "ORLEN Paczka"]].map(([code, label]) => ({ code, label })) })
      if (path === "/api/shipping/logistic_classes") return answer(200, { logistic_classes: [{ code: "S", label: "Gabaryt S", description: "" }, { code: "M", label: "Gabaryt M", description: "" }] })
      if (path === "/api/products") {
        const eans = (q.get("product_references") ?? "").split(",").map((r) => r.replace(/^EAN\|/, "")).filter(Boolean)
        return answer(200, { products: eans.filter(demoHasCard).map((ean) => ({ product_id: ean, product_id_type: "EAN", product_sku: `E${ean}`, product_title: `Karta ${ean}`, category_code: "demo" })) })
      }
      if (path === "/api/offers") {
        const all = [...state.offers.values()].map((o) => ({
          ...o,
          product_sku: `E${o.ean}`,
          product_references: [{ reference: o.ean, reference_type: "EAN" }],
          active: o.quantity > 0,
          inactivity_reasons: o.quantity > 0 ? [] : ["ZERO_QUANTITY"],
          all_prices: [{ price: o.price, unit_origin_price: o.price, unit_discount_price: null, volume_prices: [] }],
        }))
        return answer(200, { offers: page(all), total_count: all.length })
      }
      if (path === "/api/orders") {
        maybeDemoOrder(state, now())
        const ids = q.get("order_ids")?.split(",")
        const since = Date.parse(q.get("start_update_date") ?? "")
        const all = [...state.orders.values()].filter((o) => (ids ? ids.includes(String(o.order_id)) : !Number.isFinite(since) || Date.parse(String(o.last_updated_date)) >= since))
        return answer(200, { orders: page(all), total_count: all.length })
      }
      if (path === "/api/orders/documents") {
        const ids = (q.get("order_ids") ?? "").split(",")
        return answer(200, { order_documents: state.documents.filter((d) => ids.includes(d.order_id)) })
      }
      if (path === "/api/returns") {
        /* The first delivered order comes back. */
        const back = [...state.orders.values()].find((o) => o.order_state === "SHIPPED" || o.order_state === "RECEIVED")
        const at = back ? String(back.last_updated_date) : ""
        return answer(200, { data: back ? [{ id: `R-${back.order_id}`, rma: `RMA-${back.order_id}`, order_id: back.order_id, state: "IN_PROGRESS", date_created: at, last_updated: at, return_lines: [{ order_line_id: (back.order_lines as Json[])[0]?.order_line_id, quantity: 1, reason_code: "CHANGED_MIND" }] }] : [] })
      }
      const status = /^\/api\/offers\/(?:stock\/)?imports\/([^/]+)(?:\/(status|error_report))?$/.exec(path) ?? /^\/api\/offers\/pricing\/imports\/([^/]+)\/(error_report)$/.exec(path)
      const imp = state.imports.get(status?.[1] ?? q.get("import_id") ?? "")
      const summary = imp && { status: imp.status, lines_in_error: imp.errors.length, has_error_report: imp.errors.length > 0 }
      if (path === "/api/offers/pricing/imports") return answer(200, { data: summary ? [summary] : [] })
      if (status && !imp) return failure(404, "Import not found")
      if (status && imp) return status[2] === "error_report" ? answer(200, ["offer-sku;errors", ...imp.errors.map((e) => `${e.sku};${e.message}`)].join("\n")) : answer(200, summary)
    }

    if (init.method === "POST" && path === "/api/offers") {
      const list = parseBody(init.body)?.offers
      const errors: Array<{ sku: string; message: string }> = []
      for (const o of (Array.isArray(list) ? list : []) as Json[]) {
        const sku = String(o.shop_sku ?? "")
        const ean = String(o.product_id ?? "")
        if (!sku || !demoHasCard(ean)) errors.push({ sku, message: "The product does not exist" })
        else {
          const have = state.offers.get(sku)
          state.offers.set(sku, { shop_sku: sku, offer_id: have?.offer_id ?? 5000 + ++state.seq, ean, price: Number(o.price), quantity: Number(o.quantity ?? 0) })
        }
      }
      return answer(201, { import_id: Number(newImport(state, errors)) })
    }
    const file = init.method === "POST" ? /^\/api\/offers\/(stock|pricing)\/imports$/.exec(path) : null
    if (file) {
      const part = init.body instanceof FormData ? init.body.get("file") : null
      if (!part || typeof part === "string") return failure(400, "file: missing")
      const errors: Array<{ sku: string; message: string }> = []
      for (const r of parseCsv(await part.text())) {
        const offer = state.offers.get(r["offer-sku"])
        if (!offer) errors.push({ sku: r["offer-sku"], message: "The offer does not exist" })
        else if (file[1] === "stock") offer.quantity = Number(r.quantity)
        else offer.price = Number(r.price)
      }
      return answer(201, { import_id: newImport(state, errors) })
    }

    const act = /^\/api\/orders\/([^/]+)\/(accept|tracking|ship|cancel|documents)$/.exec(path)
    const order = act ? state.orders.get(act[1]) : undefined
    if (act && !order) return failure(404, "Order not found")
    if (act && order) {
      const at = String(order.order_state)
      if (act[2] === "accept") {
        if (at !== "WAITING_ACCEPTANCE") return failure(400, "The order is not waiting for acceptance", "ORDER_INVALID_STATE")
        /* The simulated buyer is charged at once. */
        moveOrder(state, order, "SHIPPING", now(), { customer_debited_date: new Date(now()).toISOString() })
        return answer(204)
      }
      if (act[2] === "documents") {
        const json = init.body instanceof Uint8Array ? /name="order_documents"\r\nContent-Type: application\/json\r\n\r\n(.+)\r\n--/.exec(new TextDecoder().decode(init.body))?.[1] : undefined
        const name = json ? (JSON.parse(json) as { order_documents: Array<{ file_name: string; type_code: string }> }).order_documents[0] : null
        if (!name) return failure(400, "order_documents: missing")
        state.documents.push({ id: ++state.seq, order_id: act[1], file_name: name.file_name, type: name.type_code })
        return answer(200, { errors_count: 0, order_documents: [] })
      }
      if (act[2] === "cancel") {
        if (at !== "SHIPPING" && !at.startsWith("WAITING")) return failure(400, "The order cannot be cancelled")
        moveOrder(state, order, "CANCELED", now())
        return answer(204)
      }
      if (at !== "SHIPPING") return failure(400, "The order is not being shipped")
      if (act[2] === "tracking") {
        const b = parseBody(init.body)
        state.orders.set(act[1], { ...order, shipping_tracking: b?.tracking_number ?? null, shipping_carrier_code: b?.carrier_code ?? null })
      } else moveOrder(state, order, "SHIPPED", now())
      return answer(204)
    }
    return failure(501, `Not simulated in demo mode: ${init.method} ${path}`)
  }
}
