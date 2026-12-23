/**
 * A fake bunny.net and a fake Medusa container. The fake storage behaves like
 * the real one where it matters: a folder exists while it has files, deleting
 * a folder path deletes everything in it, a wrong key answers 401, and more
 * than five lists at once answer 400.
 */
import { createHash } from "node:crypto"
import KodaBunnyModuleService from "../src/modules/bunny/service.ts"
import { BUNNY_MODULE } from "../src/modules/bunny/lib/constants.ts"
import type { BunnyPluginOptions } from "../src/modules/bunny/lib/options.ts"

export const PASSWORD = "zone-password-for-tests"
export const API_KEY = "scoped-api-key-for-tests"
export const CDN = "https://shop-test.b-cdn.net"

export const OPTIONS: BunnyPluginOptions = { storageZone: "shop-test", storagePassword: PASSWORD, cdnUrl: CDN, folder: "clients/shop", allowDelete: true }

type Stored = { content: Buffer; type: string }
export interface Call {
  method: string
  url: string
  key: string
}

export class FakeBunny {
  readonly files = new Map<string, Stored>()
  readonly calls: Call[] = []
  /** Other hosts the plugin may download photos from. */
  readonly web = new Map<string, { status?: number; type?: string; body?: Buffer; location?: string }>()
  private listing = 0
  mostLists = 0
  account = true

  constructor(files: Record<string, number | string> = {}) {
    for (const [key, value] of Object.entries(files)) this.files.set(key, { content: typeof value === "number" ? Buffer.alloc(value, 1) : Buffer.from(value), type: "image/webp" })
  }

  readonly fetch = (async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const method = init.method ?? "GET"
    const key = String((init.headers as Record<string, string> | undefined)?.AccessKey ?? "")
    this.calls.push({ method, url: String(url), key })
    if (url.host === "storage.bunnycdn.com") return this.storage(url, method, key, init)
    if (url.host === "api.bunny.net") return this.core(url, method, key)
    const page = this.web.get(`${url.origin}${url.pathname}`)
    if (!page) return new Response("", { status: 404 })
    if (page.location) return new Response(null, { status: 302, headers: { location: page.location } })
    return new Response(new Uint8Array(page.body ?? Buffer.from("picture")), { status: page.status ?? 200, headers: { "content-type": page.type ?? "image/jpeg" } })
  }) as typeof fetch

  private async storage(url: URL, method: string, key: string, init: RequestInit): Promise<Response> {
    if (key !== PASSWORD) return new Response("{}", { status: 401 })
    const [zone, ...rest] = url.pathname.slice(1).split("/").map(decodeURIComponent)
    if (zone !== "shop-test") return new Response("{}", { status: 401 })
    const path = rest.join("/")
    if (method === "PUT") {
      const content = Buffer.from(init.body as Uint8Array)
      const sum = createHash("sha256").update(content).digest("hex").toUpperCase()
      if ((init.headers as Record<string, string>).Checksum !== sum) return new Response("{}", { status: 400 })
      this.files.set(path, { content, type: String((init.headers as Record<string, string>)["content-type"]) })
      return new Response("{}", { status: 201 })
    }
    if (method === "DELETE") {
      const hit = [...this.files.keys()].filter((k) => k === path || k.startsWith(`${path.replace(/\/$/, "")}/`))
      for (const k of hit) this.files.delete(k)
      return new Response("{}", { status: hit.length ? 200 : 404 })
    }
    if (path !== "" && !path.endsWith("/")) {
      const f = this.files.get(path)
      return f ? new Response(new Uint8Array(f.content), { headers: { "content-type": f.type } }) : new Response("", { status: 404 })
    }
    this.listing += 1
    this.mostLists = Math.max(this.mostLists, this.listing)
    await new Promise((r) => setTimeout(r, 2))
    this.listing -= 1
    const entries = new Map<string, { ObjectName: string; Length: number; LastChanged: string; IsDirectory: boolean }>()
    for (const [k, f] of this.files) {
      if (!k.startsWith(path)) continue
      const [name, ...more] = k.slice(path.length).split("/")
      entries.set(name, { ObjectName: name, Length: more.length ? 0 : f.content.length, LastChanged: "2026-05-04T10:20:30.123", IsDirectory: more.length > 0 })
    }
    return Response.json([...entries.values()])
  }

  private core(url: URL, method: string, key: string): Response {
    if (key !== API_KEY) return new Response("{}", { status: 401 })
    if (!this.account) return new Response("{}", { status: 403 })
    if (url.pathname === "/storagezone") {
      return Response.json([
        {
          Id: 7,
          Name: "shop-test",
          Password: "SECRET-write",
          ReadOnlyPassword: "SECRET-read",
          StorageUsed: 5_000_000,
          FilesStored: 42,
          PullZones: [
            { Id: 1, Name: "other", Hostnames: [{ Value: "other.b-cdn.net" }] },
            { Id: 9, Name: "shop", Hostnames: [{ Value: "shop-test.b-cdn.net" }], OptimizerEnabled: true, OptimizerEnableManipulationEngine: true, ZoneSecurityKey: "SECRET-sign", MonthlyCharges: 0.84 },
          ],
        },
      ])
    }
    if (url.pathname === "/statistics") {
      return Response.json({ TotalBandwidthUsed: 300, TotalRequestsServed: 30, CacheHitRate: 91.5, BandwidthUsedChart: { "2026-05-01T00:00:00Z": 100, "2026-05-02T00:00:00Z": 200 }, RequestsServedChart: { "2026-05-01T00:00:00Z": 10, "2026-05-02T00:00:00Z": 20 } })
    }
    if (url.pathname === "/purge" && method === "POST") return new Response("", { status: 200 })
    return new Response("", { status: 404 })
  }

  keys(): string[] {
    return [...this.files.keys()].sort()
  }
  count(method: string, host = "storage.bunnycdn.com"): number {
    return this.calls.filter((c) => c.method === method && c.url.includes(host)).length
  }
}

export const logs: string[] = []
export const logger = {
  info: (m: string) => void logs.push(`info ${m}`),
  warn: (m: string) => void logs.push(`warn ${m}`),
  error: (m: string) => void logs.push(`error ${m}`),
  debug: () => undefined,
} as never

type Row = Record<string, unknown>
export interface StoreData {
  product?: Row[]
  product_category?: Row[]
  product_collection?: Row[]
  order_line_item?: Row[]
}

export function container(options: BunnyPluginOptions, data: StoreData = {}, extra: Row = {}) {
  const svc = new KodaBunnyModuleService({ logger }, options)
  const reads: string[] = []
  const registry: Row = {
    [BUNNY_MODULE]: svc,
    query: {
      graph: async ({ entity, filters, pagination }: { entity: keyof StoreData; filters?: Row; pagination?: { take: number; skip: number } }) => {
        reads.push(entity)
        let rows = data[entity] ?? []
        for (const [k, v] of Object.entries(filters ?? {})) rows = rows.filter((r) => (Array.isArray(v) ? v.includes(r[k]) : r[k] === v))
        return { data: rows.slice(pagination?.skip ?? 0, (pagination?.skip ?? 0) + (pagination?.take ?? 1000)) }
      },
    },
    ...extra,
  }
  return {
    svc,
    reads,
    resolve<T>(key: string, opts?: { allowUnregistered?: boolean }): T {
      if (key in registry) return registry[key] as T
      if (opts?.allowUnregistered) return undefined as T
      throw new Error(`not registered: ${key}`)
    },
  }
}

export const product = (id: string, title: string, images: string[], more: Row = {}): Row => ({
  id,
  title,
  status: "published",
  thumbnail: images[0] ?? null,
  images: images.map((url, rank) => ({ id: `img_${id}_${rank}`, url, rank })),
  variants: [],
  ...more,
})

export const file = (path: string) => `${CDN}/clients/shop/${path}`

const realFetch = globalThis.fetch
export function use(fake: FakeBunny): FakeBunny {
  globalThis.fetch = fake.fetch
  return fake
}
export function restoreFetch(): void {
  globalThis.fetch = realFetch
}
