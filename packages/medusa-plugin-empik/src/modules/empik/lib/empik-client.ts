/**
 * THE EMPIK MARKETPLACE CLIENT (the Mirakl seller API). One class, every
 * call goes through it.
 *
 *   - The key goes in `Authorization` as it is, without "Bearer".
 *   - READS are a whitelist. A WRITE needs a route of the armed writer that
 *     asks for it; anything else is refused before the network.
 *   - Network errors and 5xx are retried for reads and for writes whose
 *     repeat changes nothing. 429 waits as long as `Retry-After` says, once.
 *   - The key is masked in every message.
 */

import type { Multipart } from "./order-input"
import type { WriterKey } from "./constants"

export class EmpikApiError extends Error {
  readonly status: number
  readonly transient: boolean
  /** `code` of the error body, for example ORDER_INVALID_STATE. */
  readonly code: string | null
  /**
   * A write that must not be repeated failed without a clear answer
   * (network, timeout, 5xx): Empik may have done it. Never retry blindly;
   * read the state from Empik first. `transient` is false then.
   */
  readonly outcomeUnknown: boolean

  constructor(status: number, message: string, transient: boolean, code: string | null = null, outcomeUnknown = false) {
    super(message)
    this.name = "EmpikApiError"
    this.status = status
    this.transient = transient
    this.code = code
    this.outcomeUnknown = outcomeUnknown
  }
}

export class EmpikBlockedError extends Error {
  constructor(method: string, path: string) {
    super(`The Empik client refuses ${method} ${path}: not a read, and no armed writer covers it.`)
    this.name = "EmpikBlockedError"
  }
}

/** One path segment of ours (an order id), URL encoded; never `.` or `..`, which a URL parser would resolve. */
const SEG = "(?!(?:\\.|%2[eE]){1,2}(?:/|$))[^/?#]+"

const READS: RegExp[] = [
  /^\/api\/account$/,
  /^\/api\/orders$/,
  /^\/api\/orders\/documents$/,
  /^\/api\/offers$/,
  /^\/api\/products$/,
  /^\/api\/returns$/,
  /^\/api\/shipping\/carriers$/,
  /^\/api\/shipping\/logistic_classes$/,
  new RegExp(`^/api/offers/imports/${SEG}$`),
  new RegExp(`^/api/offers/imports/${SEG}/error_report$`),
  new RegExp(`^/api/offers/stock/imports/${SEG}/status$`),
  new RegExp(`^/api/offers/stock/imports/${SEG}/error_report$`),
  /^\/api\/offers\/pricing\/imports$/,
  new RegExp(`^/api/offers/pricing/imports/${SEG}/error_report$`),
]

type WriteMethod = "POST" | "PUT"

/**
 * `repeatable`: the same call twice leaves Empik as after one. Every offer
 * file carries absolute values, and the order calls answer "wrong state"
 * the second time, which the caller reads as done. A second document upload
 * would add a second file.
 */
const WRITES: Array<{ method: WriteMethod; path: RegExp; writer: WriterKey; repeatable: boolean }> = [
  { method: "POST", path: /^\/api\/offers$/, writer: "offers", repeatable: true },
  { method: "POST", path: /^\/api\/offers\/stock\/imports$/, writer: "stock", repeatable: true },
  { method: "POST", path: /^\/api\/offers\/pricing\/imports$/, writer: "stock", repeatable: true },
  { method: "PUT", path: new RegExp(`^/api/orders/${SEG}/accept$`), writer: "acceptance", repeatable: true },
  { method: "PUT", path: new RegExp(`^/api/orders/${SEG}/tracking$`), writer: "orderStatus", repeatable: true },
  { method: "PUT", path: new RegExp(`^/api/orders/${SEG}/ship$`), writer: "orderStatus", repeatable: true },
  { method: "PUT", path: new RegExp(`^/api/orders/${SEG}/cancel$`), writer: "orderStatus", repeatable: true },
  { method: "POST", path: new RegExp(`^/api/orders/${SEG}/documents$`), writer: "documents", repeatable: false },
]

export function isReadRoute(path: string): boolean {
  return READS.some((r) => r.test(path))
}

/** The writer that may call this write route, or null when it is no write route. */
export function writerOfRoute(method: string, path: string): WriterKey | null {
  return WRITES.find((r) => r.method === method && r.path.test(path))?.writer ?? null
}

/** A path segment from a value (an order id): encoded, never a slash, never a dot segment. */
export function seg(value: string): string {
  if (value === "" || value === "." || value === "..") throw new Error(`Not a path segment: "${value}"`)
  return encodeURIComponent(value)
}

export function maskSecrets(text: string, secrets: readonly (string | null | undefined)[]): string {
  let out = text
  for (const s of secrets) {
    if (!s || s.length < 6) continue
    for (const f of new Set([s, encodeURIComponent(s)])) out = out.split(f).join(`${s.slice(0, 3)}***`)
  }
  return out
}

/** Retry-After in seconds or as an HTTP date, bounded to 1 s .. 2 min. */
export function retryAfterMs(header: string | null, now: number = Date.now()): number | null {
  if (!header || !header.trim()) return null
  const raw = header.trim()
  const ms = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) * 1000 : Date.parse(raw) - now
  if (!Number.isFinite(ms)) return null
  return Math.min(120_000, Math.max(1_000, Math.round(ms)))
}

/**
 * The message and code of an error body: `{ message, code? }`, or
 * `{ errors: [{ message, code?, field? }] }`. Anything else: the status.
 */
export function parseEmpikError(status: number, text: string): { message: string; code: string | null } {
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = null
  }
  const pick = (o: Record<string, unknown>) => ({
    message: typeof o.message === "string" && o.message.trim() ? o.message.trim() : null,
    code: typeof o.code === "string" && o.code ? o.code : null,
    field: typeof o.field === "string" && o.field ? o.field : null,
  })
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const own = pick(body as Record<string, unknown>)
    const list = (body as { errors?: unknown }).errors
    const parts = (Array.isArray(list) ? list : []).filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object").map(pick)
    const joined = parts
      .map((p) => (p.message && p.field ? `${p.field}: ${p.message}` : p.message))
      .filter(Boolean)
      .join("; ")
    return { message: (joined || own.message || `HTTP ${status}`).slice(0, 400), code: own.code ?? parts.find((p) => p.code)?.code ?? null }
  }
  const plain = text.trim().slice(0, 300)
  return { message: plain && !plain.startsWith("<") ? plain : `HTTP ${status}`, code: null }
}

export type Query = Record<string, string | number | null | undefined>

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string | FormData | Uint8Array<ArrayBuffer>; signal?: AbortSignal },
) => Promise<{
  ok: boolean
  status: number
  headers: { get(name: string): string | null }
  text(): Promise<string>
}>

export interface EmpikClientOptions {
  apiKey: string
  baseUrl: string
  shopId?: string | null
  timeoutMs: number
  userAgent: string
  /** The writers that may write through this client (the armed ones). Default: none. */
  writers?: readonly WriterKey[]
  logger?: { warn(msg: string): void }
  fetch?: FetchLike
  sleep?: (ms: number) => Promise<void>
}

const PAUSES_MS = [1_000, 4_000]

const isMultipart = (body: unknown): body is Multipart => Boolean(body) && typeof body === "object" && (body as Multipart).bytes instanceof Uint8Array

export class EmpikClient {
  private readonly o: EmpikClientOptions
  private readonly fetch_: FetchLike
  private readonly sleep_: (ms: number) => Promise<void>

  constructor(options: EmpikClientOptions) {
    this.o = options
    this.fetch_ = options.fetch ?? (globalThis.fetch as unknown as FetchLike)
    this.sleep_ = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
  }

  /** A JSON read. Refused before the network when the route is not on the list. */
  async read<T>(path: string, query: Query = {}): Promise<T> {
    if (!isReadRoute(path)) throw new EmpikBlockedError("GET", path)
    return this.json<T>("GET", path, await this.send("GET", path, query, undefined, true))
  }

  /** A read of a text file (an import error report). */
  async readText(path: string): Promise<string> {
    if (!isReadRoute(path)) throw new EmpikBlockedError("GET", path)
    return this.send("GET", path, {}, undefined, true)
  }

  /** A write for one writer. Refused before the network unless the writer is armed and covers the route. */
  async write<T>(writer: WriterKey, method: WriteMethod, path: string, body?: Record<string, unknown> | FormData | Multipart): Promise<T> {
    const route = WRITES.find((r) => r.method === method && r.path.test(path))
    if (!route || route.writer !== writer || !(this.o.writers ?? []).includes(writer)) throw new EmpikBlockedError(method, path)
    return this.json<T>(method, path, await this.send(method, path, {}, body, route.repeatable))
  }

  wait(ms: number): Promise<void> {
    return this.sleep_(ms)
  }

  private json<T>(method: string, path: string, text: string): T {
    if (!text.trim()) return null as T
    try {
      return JSON.parse(text) as T
    } catch {
      throw new EmpikApiError(200, `Empik ${method} ${path}: the answer is not JSON`, false)
    }
  }

  private mask(text: string): string {
    return maskSecrets(text, [this.o.apiKey])
  }

  private async send(method: "GET" | WriteMethod, path: string, query: Query, body: Record<string, unknown> | FormData | Multipart | undefined, repeatable: boolean): Promise<string> {
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(query)) if (v !== null && v !== undefined && v !== "") params.set(k, String(v))
    if (this.o.shopId) params.set("shop_id", this.o.shopId)
    const qs = params.toString()
    const url = `${this.o.baseUrl}${path}${qs ? `?${qs}` : ""}`
    const headers: Record<string, string> = { Authorization: this.o.apiKey, Accept: "application/json, text/csv;q=0.9, */*;q=0.5", "User-Agent": this.o.userAgent }
    /* Without a body, fetch sends `Content-Length: 0` on PUT and POST: the ship and cancel calls need it. */
    let payload: string | FormData | Uint8Array<ArrayBuffer> | undefined
    if (body instanceof FormData) payload = body
    else if (isMultipart(body)) {
      payload = body.bytes
      headers["Content-Type"] = body.contentType
    }
    else if (body !== undefined) {
      payload = JSON.stringify(body)
      headers["Content-Type"] = "application/json"
    }

    let waited429 = false
    for (let attempt = 0; ; attempt++) {
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), this.o.timeoutMs)
      let res: Awaited<ReturnType<FetchLike>>
      let text: string
      try {
        res = await this.fetch_(url, { method, headers, body: payload, signal: ctl.signal })
        text = await res.text()
      } catch (e) {
        clearTimeout(timer)
        const reason = ctl.signal.aborted ? `timed out after ${this.o.timeoutMs} ms` : e instanceof Error ? e.message : String(e)
        if (repeatable && attempt < PAUSES_MS.length) {
          await this.sleep_(PAUSES_MS[attempt])
          continue
        }
        if (!repeatable) throw new EmpikApiError(0, this.mask(`Empik ${method} ${path}: ${reason}; it may have gone through`), false, null, true)
        throw new EmpikApiError(0, this.mask(`Empik ${method} ${path}: ${reason}`), true)
      }
      clearTimeout(timer)
      if (res.ok) return text

      const { message, code } = parseEmpikError(res.status, text)
      const full = this.mask(`Empik ${method} ${path}: ${res.status} ${message}`)
      if (res.status === 429 && !waited429) {
        waited429 = true
        const wait = retryAfterMs(res.headers.get("retry-after")) ?? 30_000
        this.o.logger?.warn(`[empik] Rate limited on ${method} ${path}, waiting ${Math.round(wait / 1000)} s.`)
        await this.sleep_(wait)
        attempt--
        continue
      }
      const server = res.status >= 500
      if (server && repeatable && attempt < PAUSES_MS.length) {
        await this.sleep_(PAUSES_MS[attempt])
        continue
      }
      if (server && !repeatable) throw new EmpikApiError(res.status, `${full}; it may have gone through`, false, code, true)
      throw new EmpikApiError(res.status, full, server || res.status === 429, code)
    }
  }
}
