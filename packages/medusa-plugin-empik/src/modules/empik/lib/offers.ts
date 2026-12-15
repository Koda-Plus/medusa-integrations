/**
 * Offer rows as the admin sees them. Pure.
 */
import { isOfferState } from "./constants"
import type { OfferDto } from "./contract"
import { OFFER_PROBLEMS, type OfferProblem } from "./offer-payload"

export const OFFER_FIELDS = ["id", "key", "sku", "ean", "variant_id", "product_id", "title", "state", "problems", "origin", "listed", "active", "inactivity", "content_hash", "price", "quantity", "offer_id", "card", "card_ean", "card_checked_at", "refused_hash", "retry_at", "last_error", "synced_at", "demo"]

export const iso = (v: unknown): string | null => {
  if (v instanceof Date) return v.toISOString()
  const t = typeof v === "string" && v ? Date.parse(v) : Number.NaN
  return Number.isFinite(t) ? new Date(t).toISOString() : null
}

export function priceOf(v: unknown): number | null {
  const amount = v && typeof v === "object" ? (v as { amount?: unknown }).amount : null
  return typeof amount === "number" && Number.isFinite(amount) ? amount : null
}

export function toOfferDto(r: Record<string, unknown> & { id: string }): OfferDto {
  const amount = priceOf(r.price)
  return {
    id: r.id,
    sku: typeof r.sku === "string" ? r.sku : null,
    ean: typeof r.ean === "string" ? r.ean : null,
    variantId: String(r.variant_id ?? ""),
    productId: String(r.product_id ?? ""),
    title: String(r.title ?? ""),
    state: isOfferState(r.state) ? r.state : "pending",
    problems: Array.isArray(r.problems) ? r.problems.filter((p): p is OfferProblem => (OFFER_PROBLEMS as readonly string[]).includes(String(p))) : [],
    origin: r.origin === "plugin" || r.origin === "adopted" ? r.origin : null,
    listed: r.listed === true,
    active: typeof r.active === "boolean" ? r.active : null,
    inactivity: Array.isArray(r.inactivity) ? r.inactivity.map(String) : [],
    price: amount === null ? null : { amount, currency_code: "pln" },
    quantity: typeof r.quantity === "number" ? r.quantity : null,
    offerId: typeof r.offer_id === "string" ? r.offer_id : null,
    lastError: typeof r.last_error === "string" ? r.last_error : null,
    syncedAt: iso(r.synced_at),
    demo: r.demo === true,
  }
}

/** sku;ean;title for a spreadsheet: quoted, and a cell never starts a formula. */
export function missingCardsCsv(rows: ReadonlyArray<Record<string, unknown>>): string {
  const cell = (v: unknown) => {
    const s = String(v ?? "")
    return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
  }
  return `\uFEFF${[["sku", "ean", "title"], ...rows.map((r) => [r.sku, r.ean, r.title])].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`
}
