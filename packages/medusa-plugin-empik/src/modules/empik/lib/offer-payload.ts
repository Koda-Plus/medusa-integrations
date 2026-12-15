/**
 * ONE VARIANT AS AN EMPIK OFFER. Pure: the catalog reader hands a variant
 * over, this returns what Empik gets and what stops it, without I/O.
 *
 * An offer hangs on an Empik PRODUCT CARD found by EAN. The card holds the
 * name, description and images, the offer holds the rest:
 *
 *   content  EAN, state, lead time, logistic class, custom fields. The
 *            offers writer sends it, only for offers it created itself,
 *            because Empik resets every field such a call leaves out.
 *   values   quantity and price, which the stock writer keeps current on
 *            every matched offer.
 *
 * A variant with a PROBLEM is never created on Empik, and one already there
 * goes to quantity 0. Its row says why.
 */

import { createHash } from "node:crypto"
import { LIMITS } from "./constants"
import type { ResolvedEmpikOptions } from "./options"

/** One variant of the synced sales channel, as the catalog reader builds it. */
export interface CatalogVariant {
  id: string
  sku: string | null
  title: string | null
  ean: string | null
  manageInventory: boolean
  productId: string
  productTitle: string | null
  productStatus: string | null
  multiVariant: boolean
  /** The calculated price in major units (129.99), or null without one. */
  price: { amount: number; taxInclusive: boolean } | null
  /** Units available in the channel's locations; undefined without an inventory item. */
  available: number | undefined
}

export const OFFER_PROBLEMS = ["no_sku", "bad_sku", "duplicate_sku", "no_ean", "bad_ean", "no_card", "no_price", "net_price", "no_stock_info"] as const
export type OfferProblem = (typeof OFFER_PROBLEMS)[number]

/** Problems of an offer that does not exist yet: a matched offer already has its card. */
export const CREATE_ONLY: readonly OfferProblem[] = ["no_ean", "bad_ean", "no_card"]

/** Quantity sent for a variant whose inventory Medusa does not manage (always in stock in the store). */
export const UNMANAGED_STOCK = 999
const MAX_QUANTITY = 2_000_000_000

export interface OfferContent {
  ean: string | null
  state_code: string
  leadtime_to_ship: number | null
  logistic_class: string | null
  additional: Array<{ code: string; value: string }>
}

export interface BuiltOffer {
  /** The row key: the SKU, or `variant:<id>` for a variant without one (or sharing one). */
  key: string
  sku: string | null
  variantId: string
  productId: string
  ean: string | null
  title: string
  content: OfferContent
  contentHash: string
  /** Major units, two decimals. Null without a usable price. */
  price: number | null
  /** 0 for an unpublished product. Null while the stock is unknown. */
  quantity: number | null
  problems: OfferProblem[]
}

/** GTIN-8, 12, 13 or 14 with a right check digit. */
export function validEan(value: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(value)) return false
  const digits = [...value].map(Number)
  const check = digits.pop() as number
  const sum = digits.reverse().reduce((a, d, i) => a + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}

/** A SKU Empik takes and a semicolon file carries: up to 40 characters, no slash, semicolon, quote or control character. */
export function validSku(value: string): boolean {
  return value.length <= LIMITS.sku && !/[/;"\r\n\t]/.test(value)
}

/** The product name and the variant title, for the admin. */
export function offerTitle(v: Pick<CatalogVariant, "productTitle" | "title" | "multiVariant">): string {
  const base = (v.productTitle ?? "").replace(/\s+/g, " ").trim()
  const variant = (v.title ?? "").replace(/\s+/g, " ").trim()
  return v.multiVariant && variant && variant.toLowerCase() !== base.toLowerCase() ? `${base} ${variant}`.trim() : base
}

/** Two decimals, rounded the way a cashier would (1.005 is 1.01). */
export function round2(amount: number): number {
  return Math.round(Number((amount * 100).toFixed(4))) / 100
}

export function hashOf(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32)
}

/** SKUs two variants share: neither can be matched to an offer. */
export function duplicateSkus(variants: readonly Pick<CatalogVariant, "sku">[]): Set<string> {
  const seen = new Set<string>()
  const twice = new Set<string>()
  for (const v of variants) {
    if (!v.sku) continue
    if (seen.has(v.sku)) twice.add(v.sku)
    seen.add(v.sku)
  }
  return twice
}

/**
 * `demand` is what Empik buyers already took that Medusa does not know yet
 * (orders waiting for acceptance, payment or the import): those units are
 * not offered a second time.
 */
export function buildOffer(v: CatalogVariant, o: ResolvedEmpikOptions["catalog"], demand: ReadonlyMap<string, number> = new Map(), duplicates: ReadonlySet<string> = new Set()): BuiltOffer {
  const problems: OfferProblem[] = []
  const shared = v.sku !== null && duplicates.has(v.sku)
  if (!v.sku) problems.push("no_sku")
  else if (!validSku(v.sku)) problems.push("bad_sku")
  else if (shared) problems.push("duplicate_sku")
  const ean = v.ean?.replace(/[\s-]/g, "") || null
  if (!ean) problems.push("no_ean")
  else if (!validEan(ean)) problems.push("bad_ean")

  let price: number | null = null
  if (!v.price || !Number.isFinite(v.price.amount) || round2(v.price.amount) <= 0) problems.push("no_price")
  else if (!v.price.taxInclusive) problems.push("net_price")
  else price = round2(v.price.amount)

  let quantity: number | null = null
  if (!v.manageInventory) quantity = UNMANAGED_STOCK
  else if (v.available === undefined) problems.push("no_stock_info")
  else quantity = Math.min(MAX_QUANTITY, Math.max(0, Math.floor(v.available) - o.stockBuffer - ((v.sku && demand.get(v.sku)) || 0)))
  if (v.productStatus !== "published") quantity = 0

  const content: OfferContent = {
    ean,
    state_code: o.stateCode,
    leadtime_to_ship: o.leadTimeDays,
    logistic_class: o.logisticClass,
    additional: Object.entries(o.additionalFields)
      .map(([code, value]) => ({ code, value }))
      .sort((a, b) => (a.code < b.code ? -1 : 1)),
  }
  return {
    key: v.sku && !shared ? v.sku : `variant:${v.id}`,
    sku: v.sku,
    variantId: v.id,
    productId: v.productId,
    ean,
    title: offerTitle(v) || v.id,
    content,
    contentHash: hashOf(content),
    price,
    quantity,
    problems,
  }
}

/** One entry of `POST /api/offers`. EVERY field the plugin manages, every time: Empik resets what is missing. */
export function offerBody(sku: string, c: OfferContent, values: { price: number; quantity: number }): Record<string, unknown> {
  return {
    shop_sku: sku,
    product_id: c.ean,
    product_id_type: "EAN",
    state_code: c.state_code,
    price: values.price,
    quantity: values.quantity,
    update_delete: "update",
    ...(c.leadtime_to_ship !== null ? { leadtime_to_ship: c.leadtime_to_ship } : {}),
    ...(c.logistic_class ? { logistic_class: c.logistic_class } : {}),
    ...(c.additional.length > 0 ? { offer_additional_fields: c.additional } : {}),
  }
}
