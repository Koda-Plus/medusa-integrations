import { BunnyError } from "./errors"
import type { ResolvedBunnyOptions } from "./options"

/**
 * The bunny.net account API: four fixed requests, nothing else. The key should
 * be a scoped one (StorageZone.Read, PullZone.Read, PullZone.Statistics,
 * PullZone.Purge). The answers carry passwords and security keys next to the
 * numbers, so every field is picked by name and the rest is dropped here.
 *
 * https://bunny.net/docs/api-reference/core
 */

export interface PullZoneInfo {
  id: number
  name: string
  hostnames: string[]
  optimizer: boolean
  monthBytes: number
  monthCharges: number
}
export interface ZoneInfo {
  id: number
  bytes: number
  files: number
  pullZones: PullZoneInfo[]
}
export interface TrafficPoint {
  /** YYYY-MM-DD */
  day: string
  bytes: number
  requests: number
}
export interface Traffic {
  bytes: number
  requests: number
  hitRate: number
  days: TrafficPoint[]
}

export interface BunnyAccount {
  zone(): Promise<ZoneInfo>
  traffic(pullZoneId: number, from: Date, to: Date): Promise<Traffic>
  /** An exact address, or everything under it with a trailing `/*`. */
  purge(url: string): Promise<void>
}

type Raw = Record<string, unknown>
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0)
const str = (v: unknown): string => (typeof v === "string" ? v : "")
const raws = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter((x): x is Raw => Boolean(x) && typeof x === "object") : [])

export function pullZoneOf(raw: Raw): PullZoneInfo {
  return {
    id: num(raw.Id),
    name: str(raw.Name),
    hostnames: raws(raw.Hostnames).map((h) => str(h.Value).toLowerCase()).filter(Boolean),
    /* The Optimizer alone compresses; sized photos need its Dynamic Image API. */
    optimizer: raw.OptimizerEnabled === true && raw.OptimizerEnableManipulationEngine !== false,
    monthBytes: num(raw.MonthlyBandwidthUsed),
    monthCharges: num(raw.MonthlyCharges),
  }
}

export function trafficOf(raw: Raw): Traffic {
  const days = new Map<string, TrafficPoint>()
  const add = (chart: unknown, field: "bytes" | "requests") => {
    if (!chart || typeof chart !== "object") return
    for (const [at, value] of Object.entries(chart as Raw)) {
      const day = at.slice(0, 10)
      if (!/^\d{4}-\d\d-\d\d$/.test(day)) continue
      const point = days.get(day) ?? { day, bytes: 0, requests: 0 }
      point[field] += num(value)
      days.set(day, point)
    }
  }
  add(raw.BandwidthUsedChart, "bytes")
  add(raw.RequestsServedChart, "requests")
  return { bytes: num(raw.TotalBandwidthUsed), requests: num(raw.TotalRequestsServed), hitRate: num(raw.CacheHitRate), days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)) }
}

export class HttpAccount implements BunnyAccount {
  private readonly o: ResolvedBunnyOptions
  constructor(o: ResolvedBunnyOptions) {
    this.o = o
  }

  private async request(method: "GET" | "POST", path: string): Promise<Response> {
    let res: Response
    try {
      res = await fetch(`${this.o.apiEndpoint}${path}`, { method, redirect: "error", headers: { accept: "application/json", AccessKey: this.o.apiKey }, signal: AbortSignal.timeout(this.o.timeoutMs) })
    } catch {
      throw new BunnyError("unreachable", "The bunny.net API does not answer. Try again in a moment.")
    }
    if (res.status === 401) throw new BunnyError("unauthorized", "bunny.net refused the API key")
    if (res.status === 403) throw new BunnyError("forbidden", "The API key has no permission for this", 403)
    if (res.status === 429) throw new BunnyError("rate_limited", "bunny.net asks to slow down. Try again in a moment.", 429)
    if (!res.ok) throw new BunnyError("bunny_error", `The bunny.net API answered HTTP ${res.status}`)
    return res
  }

  private async json(path: string): Promise<unknown> {
    return (await this.request("GET", path)).json().catch(() => null)
  }

  async zone(): Promise<ZoneInfo> {
    const answer = await this.json(`/storagezone?page=0&perPage=1000&search=${encodeURIComponent(this.o.zone)}`)
    const items = raws(Array.isArray(answer) ? answer : (answer as Raw | null)?.Items)
    const zone = items.find((z) => str(z.Name).toLowerCase() === this.o.zone.toLowerCase())
    if (!zone) throw new BunnyError("not_found", "The API key does not see this storage zone", 404)
    return { id: num(zone.Id), bytes: num(zone.StorageUsed), files: num(zone.FilesStored), pullZones: raws(zone.PullZones).map(pullZoneOf) }
  }

  async traffic(pullZoneId: number, from: Date, to: Date): Promise<Traffic> {
    const q = new URLSearchParams({ pullZone: String(pullZoneId), dateFrom: from.toISOString(), dateTo: to.toISOString(), loadRequestsServed: "true", loadBandwidthUsed: "true" })
    return trafficOf(((await this.json(`/statistics?${q}`)) ?? {}) as Raw)
  }

  async purge(url: string): Promise<void> {
    await this.request("POST", `/purge?url=${encodeURIComponent(url)}&async=false`)
  }
}

/** The pull zone that serves the store's CDN address. */
export function pickPullZone(zone: ZoneInfo, o: Pick<ResolvedBunnyOptions, "pullZoneId" | "cdnUrl" | "cdnAliases">): PullZoneInfo | null {
  if (o.pullZoneId) return zone.pullZones.find((p) => p.id === o.pullZoneId) ?? null
  const hosts = [o.cdnUrl, ...o.cdnAliases].filter(Boolean).map((u) => new URL(u).host.toLowerCase())
  return zone.pullZones.find((p) => p.hostnames.some((h) => hosts.includes(h))) ?? (zone.pullZones.length === 1 ? zone.pullZones[0] : null)
}
