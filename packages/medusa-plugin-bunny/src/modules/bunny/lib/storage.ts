import { createHash } from "node:crypto"
import { LIST_CACHE_MS, MAX_PARALLEL_LISTS, UPLOAD_TIMEOUT_MS } from "./constants"
import { BunnyError } from "./errors"
import type { ResolvedZone } from "./options"
import { encodePath, nameOf, parentOf } from "./paths"

export interface StoredFile {
  /** Path in the zone. */
  key: string
  name: string
  size: number
  changedAt: string | null
}
export interface StoredFolder {
  folders: string[]
  files: StoredFile[]
}

/** What the rest of the plugin needs from a storage; the demo has its own in memory. */
export interface BunnyStorage {
  list(folderKey: string, fresh?: boolean): Promise<StoredFolder>
  put(key: string, content: Buffer, type: string): Promise<void>
  get(key: string): Promise<Response>
  /** Deletes ONE file; false when it was not there. */
  remove(key: string): Promise<boolean>
}

type Entry = { ObjectName: string; Length: number; LastChanged?: string; IsDirectory: boolean }

/** Bunny writes the time without a zone, and it is UTC. */
function utc(value: string | undefined): string | null {
  if (!value) return null
  const at = Date.parse(/Z|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`)
  return Number.isNaN(at) ? null : new Date(at).toISOString()
}

/** Bunny Storage over HTTP: https://bunny.net/docs/storage/http */
export class HttpStorage implements BunnyStorage {
  private readonly cache = new Map<string, { at: number; value: Promise<StoredFolder> }>()
  private running = 0
  private readonly waiting: Array<() => void> = []
  private readonly zone: ResolvedZone
  private readonly timeoutMs: number

  constructor(zone: ResolvedZone, timeoutMs: number) {
    this.zone = zone
    this.timeoutMs = timeoutMs
  }

  private async request(path: string, init: RequestInit = {}, timeoutMs = this.timeoutMs): Promise<Response> {
    let res: Response
    try {
      res = await fetch(`${this.zone.endpoint}/${encodeURIComponent(this.zone.zone)}/${path}`, {
        ...init,
        redirect: "error",
        headers: { ...(init.headers as Record<string, string>), AccessKey: this.zone.password },
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch {
      throw new BunnyError("unreachable", "Bunny does not answer. Try again in a moment.")
    }
    if (res.status === 401) throw new BunnyError("unauthorized", "Bunny refused the access. Check the storage zone's name, password and region.")
    if (res.status === 429) throw new BunnyError("rate_limited", "Bunny asks to slow down. Try again in a moment.", 429)
    return res
  }

  private async slot<T>(work: () => Promise<T>): Promise<T> {
    if (this.running >= MAX_PARALLEL_LISTS) await new Promise<void>((go) => this.waiting.push(go))
    this.running += 1
    try {
      return await work()
    } finally {
      this.running -= 1
      this.waiting.shift()?.()
    }
  }

  list(folderKey: string, fresh = false): Promise<StoredFolder> {
    const kept = this.cache.get(folderKey)
    if (!fresh && kept && Date.now() - kept.at < LIST_CACHE_MS) return kept.value
    const value = this.slot(() => this.read(folderKey))
    this.cache.set(folderKey, { at: Date.now(), value })
    value.catch(() => this.cache.delete(folderKey))
    return value
  }

  private async read(folderKey: string): Promise<StoredFolder> {
    const res = await this.request(folderKey ? `${encodePath(folderKey)}/` : "", { headers: { accept: "application/json" } })
    /* A folder appears with its first file, so one that is not there is empty. */
    if (res.status === 404) return { folders: [], files: [] }
    if (!res.ok) throw new BunnyError("bunny_error", `Bunny did not list the folder (HTTP ${res.status})`)
    const entries = (await res.json().catch(() => null)) as Entry[] | null
    if (!Array.isArray(entries)) throw new BunnyError("bunny_error", "Bunny answered the folder list in an unknown format")
    const files = entries
      .filter((e) => !e.IsDirectory)
      .map((e) => ({ key: [folderKey, e.ObjectName].filter(Boolean).join("/"), name: e.ObjectName, size: Number(e.Length) || 0, changedAt: utc(e.LastChanged) }))
    return { folders: entries.filter((e) => e.IsDirectory).map((e) => e.ObjectName), files }
  }

  private forget(key: string): void {
    /* A new file may also bring new folders above it. */
    for (let p = parentOf(key); ; p = parentOf(p)) {
      this.cache.delete(p)
      if (!p) break
    }
  }

  async put(key: string, content: Buffer, type: string): Promise<void> {
    /* The checksum makes Bunny refuse a file damaged on the way. */
    const checksum = createHash("sha256").update(content).digest("hex").toUpperCase()
    const res = await this.request(encodePath(key), { method: "PUT", body: new Uint8Array(content), headers: { "content-type": type, Checksum: checksum } }, UPLOAD_TIMEOUT_MS)
    if (!res.ok) throw new BunnyError("bunny_error", `Bunny did not take the file (HTTP ${res.status})`)
    this.forget(key)
  }

  async get(key: string): Promise<Response> {
    const res = await this.request(encodePath(key), {}, UPLOAD_TIMEOUT_MS)
    if (res.status === 404) throw new BunnyError("not_found", "There is no such file on Bunny", 404)
    if (!res.ok) throw new BunnyError("bunny_error", `Bunny did not return the file (HTTP ${res.status})`)
    return res
  }

  /**
   * Bunny deletes a folder with everything in it when the path names one. So
   * the parent folder is read first, and only a path listed as a file goes on.
   */
  async remove(key: string): Promise<boolean> {
    const name = nameOf(key)
    if (!name) throw new BunnyError("is_folder", "Only single files can be deleted", 400)
    const parent = await this.list(parentOf(key), true)
    if (parent.folders.includes(name)) throw new BunnyError("is_folder", "This is a folder. Only single files can be deleted.", 400)
    if (!parent.files.some((f) => f.name === name)) return false
    const res = await this.request(encodePath(key), { method: "DELETE" })
    if (!res.ok && res.status !== 404) throw new BunnyError("bunny_error", `Bunny did not delete the file (HTTP ${res.status})`)
    this.forget(key)
    return res.ok
  }
}
