/**
 * EMPIK WORKS THROUGH FILES LATER. Pure helpers around the three imports
 * (offers, stock, prices): the files, the status answers, the error reports.
 *
 * A call only says "taken". Whether a line went through comes minutes later
 * from the import status, and COMPLETE DOES NOT MEAN SUCCESS: the refused
 * lines stand in an error report. A row is "synced" only after that.
 */

export const IMPORT_KINDS = ["offers", "stock", "prices"] as const
export type ImportKind = (typeof IMPORT_KINDS)[number]

/** One line of a sent file, kept until the import ends. */
export interface SentLine {
  row_id: string
  sku: string
  price?: number
  quantity?: number
  content_hash?: string
}

/** An import without a result after this is given up and its lines are sent again. */
export const IMPORT_TIMEOUT_MS = 6 * 3_600_000

export const PATHS: Record<ImportKind, string> = {
  offers: "/api/offers",
  stock: "/api/offers/stock/imports",
  prices: "/api/offers/pricing/imports",
}

export function csvOf(kind: "stock" | "prices", lines: readonly SentLine[]): string {
  const head = kind === "stock" ? "offer-sku;quantity" : "offer-sku;price"
  return [head, ...lines.map((l) => `${l.sku};${kind === "stock" ? String(l.quantity ?? 0) : (l.price ?? 0).toFixed(2)}`)].join("\n") + "\n"
}

/** The multipart body of a stock or price file. */
export function fileForm(kind: "stock" | "prices", lines: readonly SentLine[]): FormData {
  const form = new FormData()
  form.append("file", new Blob([csvOf(kind, lines)], { type: "text/csv" }), `${kind}.csv`)
  return form
}

export function importIdOf(body: unknown): string | null {
  const id = body && typeof body === "object" ? (body as { import_id?: unknown }).import_id : null
  return typeof id === "number" || (typeof id === "string" && id) ? String(id) : null
}

export type ImportStatus = { kind: "pending" } | { kind: "dead"; status: string; reason: string | null } | { kind: "done"; errors: number; report: boolean }

const DEAD = ["FAILED", "CANCELLED", "REJECTED"]

/**
 * One status object of any of the three answers. Null or an unknown status
 * reads as pending: the price listing may not show a fresh import yet, and
 * the timeout ends what never comes back.
 */
export function parseStatus(kind: ImportKind, body: unknown): ImportStatus {
  const top = body && typeof body === "object" ? (body as Record<string, unknown>) : null
  const list = kind === "prices" && top && Array.isArray(top.data) ? top.data[0] : top
  const o = list && typeof list === "object" ? (list as Record<string, unknown>) : null
  const status = typeof o?.status === "string" ? o.status.toUpperCase() : null
  if (!o || !status) return { kind: "pending" }
  if (DEAD.includes(status)) return { kind: "dead", status, reason: typeof o.reason_status === "string" ? o.reason_status.slice(0, 300) : null }
  if (status !== "COMPLETE") return { kind: "pending" }
  const n = (v: unknown) => (typeof v === "number" && v > 0 ? v : 0)
  const report = o.has_error_report === true
  /* The count is optional: a report without one stands for at least one refused line. */
  const unsaid = report && o.lines_in_error === undefined && o.offers_in_error === undefined
  return { kind: "done", errors: unsaid ? 1 : Math.max(n(o.lines_in_error), n(o.offers_in_error)), report }
}

/** Semicolon files with or without quotes, the first row as keys. */
export function parseCsv(text: string): Array<Record<string, string>> {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const src = text.replace(/^﻿/, "")
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === "") quoted = true
    else if (c === ";") {
      row.push(cell)
      cell = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else cell += c
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim() !== ""))
  if (!head) return []
  const keys = head.map((h) => h.trim().toLowerCase())
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])))
}

/**
 * The refused SKUs of an error report with the message of each. The offer
 * report has `sku` and `error-message`, the stock and price ones
 * `offer-sku` and `errors`.
 */
export function parseReport(text: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const r of parseCsv(text)) {
    const sku = r["offer-sku"] || r["shop_sku"] || r["shop-sku"] || r["sku"]
    if (!sku) continue
    const message = r["error-message"] || r["errors"] || r["error"] || "Empik refused the line"
    out.set(sku, (out.has(sku) ? `${out.get(sku)}; ${message}` : message).slice(0, 500))
  }
  return out
}
