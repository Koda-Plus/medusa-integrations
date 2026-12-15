/**
 * WHAT A CATALOG RUN SENDS. Pure: the stored rows and the built offers go
 * in, the lines of the three files come out. The workflow only carries
 * them out.
 *
 *   offers  a new offer on an existing product card, or the whole offer
 *           again when its content changed; never an adopted offer
 *   stock   quantity of a matched offer, 0 when the variant left the
 *           channel, is not published or got a problem
 *   prices  price of a matched offer
 *
 * A row of another mode (demo, live) is never "on Empik" in this one.
 */

import type { Origin } from "./constants"
import { CREATE_ONLY, hashOf, validSku, type BuiltOffer, type OfferProblem } from "./offer-payload"

export interface OfferRowLite {
  id: string
  key: string
  sku: string | null
  origin: Origin | null
  /** Empik has this offer. */
  listed: boolean
  content_hash: string | null
  price: number | null
  quantity: number | null
  /** The values Empik refused last, and until when they are not sent again. */
  refused_hash: string | null
  retry_at: Date | string | null
  demo: boolean
}

export interface OfferLine {
  rowId: string
  built: BuiltOffer
  price: number
  quantity: number
}
export interface StockLine {
  rowId: string
  sku: string
  quantity: number
}
export interface PriceLine {
  rowId: string
  sku: string
  price: number
}

/** A refused value is tried again after this, or at once when it changed. */
export const REFUSED_PAUSE_MS = 60 * 60_000

/** The problems that count now: the ones about the product card do not matter once the offer exists. */
export function problemsOf(b: BuiltOffer, listed: boolean): OfferProblem[] {
  return listed ? b.problems.filter((p) => !CREATE_ONLY.includes(p)) : b.problems
}

/** What an attempt stands for, led by its kind: the same one refused once is not sent again before its pause ends. */
export function attemptHash(kind: "offers" | "stock" | "prices", line: { contentHash?: string; price?: number; quantity?: number }): string {
  return `${kind}:${hashOf([line.contentHash ?? null, kind === "stock" ? null : (line.price ?? null), kind === "prices" ? null : (line.quantity ?? null)])}`
}

export interface OfferPlan {
  offers: OfferLine[]
  stock: StockLine[]
  prices: PriceLine[]
  /** Lines left out because Empik refused the same values a moment ago. */
  paused: number
}

/**
 * `busy` rows wait for their own whole-offer file (row id to the quantity in
 * it), which Empik may take hours to work through. Only a lower quantity goes
 * past it: units sold in the store meanwhile must not be sold again.
 */
export function planOffers(rows: readonly OfferRowLite[], built: readonly BuiltOffer[], args: { demo: boolean; now: number; busy?: ReadonlyMap<string, number> }): OfferPlan {
  const byKey = new Map(rows.map((r) => [r.key, r]))
  const seen = new Set<string>()
  const plan: OfferPlan = { offers: [], stock: [], prices: [], paused: 0 }
  const paused = (row: OfferRowLite, hash: string): boolean => {
    const until = row.retry_at ? new Date(row.retry_at).getTime() : 0
    if (row.refused_hash !== hash || until <= args.now) return false
    plan.paused++
    return true
  }
  const stock = (row: OfferRowLite, sku: string, quantity: number) => {
    /* A SKU a semicolon file cannot carry is no offer of ours. */
    if (!validSku(sku)) return
    const waiting = args.busy?.get(row.id)
    if (waiting !== undefined && quantity >= Math.max(waiting, row.quantity ?? 0)) return
    if (row.quantity !== quantity && !paused(row, attemptHash("stock", { quantity }))) plan.stock.push({ rowId: row.id, sku, quantity })
  }

  for (const b of built) {
    seen.add(b.key)
    const row = byKey.get(b.key)
    if (!row || row.demo !== args.demo || !b.sku) continue
    const busy = args.busy?.has(row.id) === true
    if (busy && !row.listed) continue
    const problems = problemsOf(b, row.listed)
    if (!row.listed) {
      /* Nothing to take back: a variant with a problem, without a price or without units simply is not created yet. */
      if (problems.length > 0 || b.price === null || !b.quantity) continue
      const line = { contentHash: b.contentHash, price: b.price, quantity: b.quantity }
      if (!paused(row, attemptHash("offers", line))) plan.offers.push({ rowId: row.id, built: b, price: b.price, quantity: b.quantity })
      continue
    }
    if (problems.length > 0 || b.price === null || b.quantity === null) {
      stock(row, b.sku, 0)
      continue
    }
    if (busy) {
      stock(row, b.sku, b.quantity)
      continue
    }
    /* The whole offer again needs its EAN: without one only the values go. */
    if (row.origin === "plugin" && row.content_hash !== b.contentHash && b.problems.length === 0) {
      const line = { contentHash: b.contentHash, price: b.price, quantity: b.quantity }
      if (!paused(row, attemptHash("offers", line))) {
        plan.offers.push({ rowId: row.id, built: b, price: b.price, quantity: b.quantity })
        continue
      }
    }
    stock(row, b.sku, b.quantity)
    if (row.price !== b.price && !paused(row, attemptHash("prices", { price: b.price }))) plan.prices.push({ rowId: row.id, sku: b.sku, price: b.price })
  }
  for (const row of rows) {
    if (seen.has(row.key) || row.demo !== args.demo || !row.listed || !row.sku) continue
    stock(row, row.sku, 0)
  }
  return plan
}

/* ---- the Empik side of an offer (GET /api/offers) ------------------------ */

export interface RemoteOffer {
  sku: string
  offerId: string
  active: boolean
  inactivity: string[]
  /** The regular price, not a running discount. */
  price: number | null
  quantity: number
  productSku: string | null
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null)

export function parseRemoteOffer(raw: unknown): RemoteOffer | null {
  if (!raw || typeof raw !== "object") return null
  const o = raw as Record<string, unknown>
  if (typeof o.shop_sku !== "string" || !o.shop_sku || (typeof o.offer_id !== "number" && typeof o.offer_id !== "string")) return null
  const all = (Array.isArray(o.all_prices) ? o.all_prices : []).filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === "object")
  /* The default price is the one without a context (a channel or customer price has one). */
  const base = all.find((p) => !p.context && !p.channel_code) ?? (o.applicable_pricing && typeof o.applicable_pricing === "object" ? (o.applicable_pricing as Record<string, unknown>) : null)
  return {
    sku: o.shop_sku,
    offerId: String(o.offer_id),
    active: o.active === true,
    inactivity: Array.isArray(o.inactivity_reasons) ? o.inactivity_reasons.filter((r): r is string => typeof r === "string") : [],
    price: num(base?.unit_origin_price) ?? num(o.price),
    quantity: Math.max(0, Math.floor(num(o.quantity) ?? 0)),
    productSku: typeof o.product_sku === "string" ? o.product_sku : null,
  }
}

/** Reasons that concern the whole shop: one banner instead of a thousand red rows. */
export const SHOP_REASONS = ["NO_MIN_SHIPPING_RATE", "SHOP_NOT_OPEN"] as const

/** An EAN compared without leading zeros: a UPC (12 digits) and its EAN-13 form are one card. */
export const cardKey = (ean: string): string => ean.replace(/^0+/, "")

/** The card keys of the EANs Empik answered (GET /api/products). */
export function parseCards(body: unknown): Set<string> {
  const list = body && typeof body === "object" ? (body as { products?: unknown }).products : null
  const out = new Set<string>()
  for (const p of Array.isArray(list) ? list : []) {
    const id = p && typeof p === "object" ? (p as { product_id?: unknown }).product_id : null
    if ((typeof id === "string" && id) || typeof id === "number") out.add(cardKey(String(id)))
  }
  return out
}
