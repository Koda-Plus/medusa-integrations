/**
 * `GET /api/account`: the shop behind the API key, and the dictionaries the
 * connection check compares the options with. Read defensively: Empik may
 * add fields, and a missing one must not break the admin page.
 */
import type { CodeLabel, ShopDto } from "./contract"

function rec(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

/** The shop, or null when the answer is not a shop. Contact details and tax data are not taken. */
export function parseShop(body: unknown): ShopDto | null {
  const o = rec(body)
  if (!o) return null
  const id = typeof o.shop_id === "number" || (typeof o.shop_id === "string" && o.shop_id) ? String(o.shop_id) : null
  const name = typeof o.shop_name === "string" && o.shop_name.trim() ? o.shop_name.trim() : null
  if (id === null || name === null) return null
  const state = typeof o.shop_state === "string" ? o.shop_state : null
  return { id, name, state, open: state === null || state === "OPEN", currency: typeof o.currency_iso_code === "string" ? o.currency_iso_code : null }
}

/** `[{ code, label }]` under `key` (carriers, logistic_classes), or null when the answer has none. */
export function parseCodes(body: unknown, key: string): CodeLabel[] | null {
  const list = rec(body)?.[key]
  if (!Array.isArray(list)) return null
  return list
    .map(rec)
    .filter((c): c is Record<string, unknown> => c !== null && typeof c.code === "string")
    .map((c) => ({ code: String(c.code), label: typeof c.label === "string" ? c.label : String(c.code) }))
}
