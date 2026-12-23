/**
 * Options of `@koda-plus/medusa-plugin-bunny`, the same object for the plugin
 * and for its file provider:
 *
 *   const BUNNY = {
 *     storageZone: process.env.BUNNY_STORAGE_ZONE,
 *     storagePassword: process.env.BUNNY_STORAGE_PASSWORD,
 *     cdnUrl: process.env.BUNNY_CDN_URL,
 *   }
 *
 * The three values above are read from those variables when the option is not
 * set. A missing value never breaks the boot: the admin page shows the setup.
 */
import { CORE_API, DEFAULT_HEAVY_KB, DEFAULT_MAX_UPLOAD_MB, DEFAULT_REGION, DEFAULT_TIMEOUT_MS, LIMIT_MAX_UPLOAD_MB, REGIONS } from "./constants"
import { BunnyError } from "./errors"

export interface BunnyZoneOptions {
  /** The storage zone's name. */
  storageZone?: string
  /** The zone's password (Storage zone, Access), not the account API key. Server side only. */
  storagePassword?: string
  /** The zone's main region: de (default), uk, ny, la, sg, se, br, jh, syd. */
  region?: string
}

/** One place outside Medusa's catalog that uses files (your own module's table). */
export interface UsageSourceEntry {
  /** The file's address as the store keeps it. */
  url: string
  /** What uses it, shown in the panel. */
  title: string
  /** Admin path without /app, e.g. "/installations?id=1". */
  href?: string
}

export interface BunnyPluginOptions extends BunnyZoneOptions {
  /** The public address of the zone's files: the pull zone's hostname, e.g. https://my-store.b-cdn.net */
  cdnUrl?: string
  /** Other addresses of the same files (a custom hostname next to b-cdn.net), so their use is recognised. */
  cdnAliases?: string[] | string
  /** The one folder of the zone the store works in. Default: the whole zone. */
  folder?: string
  /**
   * A bunny.net API key for the traffic, the storage use and the cache purge. Optional. Use a scoped key with
   * StorageZone.Read, PullZone.Read, PullZone.Statistics and PullZone.Purge: the account key can delete everything.
   */
  apiKey?: string
  /** The pull zone to read, when the zone has several. Default: the one that serves `cdnUrl`. */
  pullZoneId?: number | string
  /** Bunny Optimizer with the Dynamic Image API is on: the admin loads small thumbnails. Default: asked from Bunny when `apiKey` is set. */
  optimizer?: boolean | string
  /** A second storage zone WITHOUT a pull zone for private files (order exports, imports). Downloads go through signed links. */
  privateZone?: BunnyZoneOptions
  /**
   * The file provider that keeps private files and everything uploaded before Bunny, e.g.
   * { resolve: "@medusajs/medusa/file-s3", options: { ... } }. Read by the provider only.
   */
  fallback?: { resolve: string | Record<string, unknown>; options?: Record<string, unknown> }
  /** The backend's public address, for links to private files. Default: MEDUSA_BACKEND_URL. */
  backendUrl?: string
  /** Delete only files this store uploaded (recognised by the name's suffix). Default true. */
  deleteOnlyOwn?: boolean | string
  /** Deleting in the panel. Default: only with NODE_ENV=production, because a local database does not know what the live store uses. */
  allowDelete?: boolean | string
  /** The largest file the panel uploads, in MB. Default 60. */
  maxUploadMb?: number | string
  /** Photos above this size are marked as heavy, in KB. Default 1024. */
  heavyImageKb?: number | string
  /** Photos on these hosts stay where they are: they are not offered to move to Bunny. */
  leaveHosts?: string[] | string
  /** Your own modules that use files: their files count as used and cannot be deleted. */
  usageSources?: Array<(container: unknown) => Promise<UsageSourceEntry[]>>
  /** Sample files made from the store's own product photos; Bunny is never called. Only `true` turns it on. */
  demo?: boolean | string
  /** Timeout of one request to Bunny in ms. Default 20000 (uploads: 3 minutes). */
  timeoutMs?: number | string
  /** Other API addresses, for tests. */
  storageEndpoint?: string
  apiEndpoint?: string
}

export interface ResolvedZone {
  zone: string
  password: string
  endpoint: string
}

export interface ResolvedBunnyOptions extends ResolvedZone {
  region: string
  regionValid: boolean
  cdnUrl: string
  cdnAliases: string[]
  folder: string
  apiKey: string
  apiEndpoint: string
  pullZoneId: number | null
  optimizer: boolean | null
  privateZone: ResolvedZone | null
  backendUrl: string
  hasFallback: boolean
  deleteOnlyOwn: boolean
  allowDelete: boolean
  maxUploadBytes: number
  heavyBytes: number
  leaveHosts: string[]
  usageSources: Array<(container: unknown) => Promise<UsageSourceEntry[]>>
  demo: boolean
  timeoutMs: number
}

type Env = Record<string, string | undefined>

export function bool(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value
  if (typeof value === "string") {
    const v = value.trim().toLowerCase()
    if (["true", "1", "yes", "on"].includes(v)) return true
    if (["false", "0", "no", "off"].includes(v)) return false
  }
  return fallback
}

export function int(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "string" && value.trim() ? Number(value.trim()) : typeof value === "number" ? value : NaN
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback
}

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "")
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(text) : text(v).split(",").map((s) => s.trim())).filter(Boolean)

/** An http(s) base address without a query and a trailing slash, or "". Plain http only for this machine. */
export function baseUrl(value: unknown): string {
  try {
    const u = new URL(text(value))
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1"
    if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return ""
    if (u.username || u.password) return ""
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, "")}`
  } catch {
    return ""
  }
}

export const trimSlashes = (s: string): string => s.trim().replace(/^\/+|\/+$/g, "")

function zoneOf(o: BunnyZoneOptions | undefined, endpoint: string): ResolvedZone | null {
  const zone = trimSlashes(text(o?.storageZone))
  const password = text(o?.storagePassword)
  if (!zone || !password) return null
  return { zone, password, endpoint: endpoint || REGIONS[text(o?.region).toLowerCase() || DEFAULT_REGION] || REGIONS[DEFAULT_REGION] }
}

export function resolveOptions(input: BunnyPluginOptions | null | undefined, env: Env = process.env): ResolvedBunnyOptions {
  const o = input ?? {}
  const region = (text(o.region) || text(env.BUNNY_STORAGE_REGION) || DEFAULT_REGION).toLowerCase()
  const demo = bool(o.demo, false)
  const endpoint = baseUrl(o.storageEndpoint)
  const pullZone = int(o.pullZoneId, 0, 0, Number.MAX_SAFE_INTEGER)
  return {
    zone: trimSlashes(text(o.storageZone) || text(env.BUNNY_STORAGE_ZONE)),
    password: text(o.storagePassword) || text(env.BUNNY_STORAGE_PASSWORD),
    endpoint: endpoint || REGIONS[region] || "",
    region,
    regionValid: Boolean(endpoint || REGIONS[region]),
    cdnUrl: baseUrl(text(o.cdnUrl) || env.BUNNY_CDN_URL),
    cdnAliases: list(o.cdnAliases).map(baseUrl).filter(Boolean),
    folder: trimSlashes(text(o.folder)),
    apiKey: text(o.apiKey) || text(env.BUNNY_API_KEY),
    apiEndpoint: baseUrl(o.apiEndpoint) || CORE_API,
    pullZoneId: pullZone > 0 ? pullZone : null,
    optimizer: o.optimizer === undefined || o.optimizer === "" ? null : bool(o.optimizer, false),
    privateZone: zoneOf(o.privateZone, endpoint),
    backendUrl: baseUrl(text(o.backendUrl) || env.MEDUSA_BACKEND_URL),
    hasFallback: Boolean(o.fallback?.resolve),
    deleteOnlyOwn: bool(o.deleteOnlyOwn, true),
    allowDelete: bool(o.allowDelete, demo || env.NODE_ENV === "production"),
    maxUploadBytes: int(o.maxUploadMb, DEFAULT_MAX_UPLOAD_MB, 1, LIMIT_MAX_UPLOAD_MB) * 1024 * 1024,
    heavyBytes: int(o.heavyImageKb, DEFAULT_HEAVY_KB, 50, 1024 * 1024) * 1024,
    leaveHosts: list(o.leaveHosts).map((h) => h.toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")),
    usageSources: Array.isArray(o.usageSources) ? o.usageSources.filter((f) => typeof f === "function") : [],
    demo,
    timeoutMs: int(o.timeoutMs, DEFAULT_TIMEOUT_MS, 1000, 120_000),
  }
}

/** The options that keep the plugin from reading Bunny. Empty in demo mode. */
export function missingOptions(o: ResolvedBunnyOptions): string[] {
  if (o.demo) return []
  const out: string[] = []
  if (!o.zone) out.push("storageZone")
  if (!o.password) out.push("storagePassword")
  if (!o.cdnUrl) out.push("cdnUrl")
  if (!o.regionValid) out.push("region")
  return out
}

/** Where private files go: a second zone, the fallback provider, or nowhere (then they are refused). */
export type PrivateMode = "zone" | "fallback" | "off"
export const privateMode = (o: ResolvedBunnyOptions): PrivateMode => (o.privateZone ? "zone" : o.hasFallback ? "fallback" : "off")

export function assertConfigured(o: ResolvedBunnyOptions): void {
  const missing = missingOptions(o)
  if (missing.length) throw new BunnyError("not_configured", `Bunny is not connected yet: ${missing.join(", ")}`, 409, { missing: missing.join(", ") })
}
