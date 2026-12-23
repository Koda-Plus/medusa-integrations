/**
 * Demo mode: a sample storage zone made from the store's OWN product photos,
 * kept in memory. It stands in for both Bunny clients, so the panel runs the
 * same code as with a real zone. Nothing is sent to Bunny, nothing changes in
 * the products, and of an uploaded file only its name, size and type stay.
 */
import { createHash } from "node:crypto"
import type { BunnyAccount, Traffic, ZoneInfo } from "../../modules/bunny/lib/account"
import { BunnyError } from "../../modules/bunny/lib/errors"
import { kindOf, slug } from "../../modules/bunny/lib/names"
import type { ResolvedBunnyOptions } from "../../modules/bunny/lib/options"
import { keyIn, nameOf, parentOf, publicUrl, relativeOf } from "../../modules/bunny/lib/paths"
import type { BunnyStorage, StoredFile, StoredFolder } from "../../modules/bunny/lib/storage"
import type { CatalogProduct } from "./catalog"

const DEMO_CDN = "https://demo-store.b-cdn.net"
const DAY = 86_400_000
/** Visitors of a public demo may click for months; the sample stays small. */
const MAX_UPLOADS = 40
/** After this long without a change the sample starts over, so the next visitor finds something to do. */
const RESET_MS = 30 * 60_000

/** The same number for the same text on every start. */
const number = (text: string, max: number): number => createHash("sha256").update(text).digest().readUInt32BE(0) % max

interface DemoFile {
  size: number
  changedAt: number
  /** The address of the real picture behind the sample file. */
  preview: string | null
}

const SAMPLES: Array<[string, number, number]> = [
  ["documents/size-guide-4be1c07a.pdf", 412_000, 64],
  ["documents/returns-form-90d2f3b8.pdf", 188_000, 41],
  ["documents/care-instructions-1fa7e6c4.pdf", 356_000, 90],
  ["images/winter-banner-7c3a91de.webp", 1_640_000, 330],
  ["images/old-logo-2ab84f10.png", 94_000, 512],
  ["videos/store-tour-c5e07d92.mp4", 18_700_000, 120],
]

export class BunnyDemo implements BunnyStorage, BunnyAccount {
  readonly options: ResolvedBunnyOptions
  private readonly started = Date.now()
  private readonly files = new Map<string, DemoFile>()
  private readonly removed = new Set<string>()
  private readonly uploads: string[] = []
  private readonly moved = new Set<string>()
  private readonly added = new Map<string, string[]>()
  private missingKey: string | null = null
  private position = 0
  private touchedAt: number | null = null

  constructor(options: ResolvedBunnyOptions) {
    this.options = { ...options, zone: "demo-store", cdnUrl: DEMO_CDN, cdnAliases: [], folder: "", optimizer: false, allowDelete: true, regionValid: true }
    this.fill()
  }

  private fill(): void {
    for (const [path, size, age] of SAMPLES) this.files.set(path, { size, changedAt: this.started - age * DAY, preview: null })
  }

  private startOver(): void {
    for (const kept of [this.files, this.removed, this.moved, this.added]) kept.clear()
    this.uploads.length = 0
    this.missingKey = null
    this.touchedAt = null
    this.fill()
  }

  /** Turns the store's products into the sample: most photos on Bunny, every sixth product still elsewhere, one heavy photo, one gone. */
  sync(products: CatalogProduct[], first: boolean): CatalogProduct[] {
    if (first) {
      this.position = 0
      if (this.touchedAt && Date.now() - this.touchedAt > RESET_MS) this.startOver()
    }
    return products.map((p) => {
      const at = this.position++
      const outside = at % 6 === 4 && !this.moved.has(p.id)
      const extra = (this.added.get(p.id) ?? []).map((key) => ({ id: null, url: publicUrl(this.options, key) }))
      if (outside) return { ...p, images: [...p.images, ...extra] }
      const images = p.images.map((image, i) => ({ id: image.id, url: publicUrl(this.options, this.fileFor(p, image.url, i, at === 1 && i === 0)) }))
      if (at === 3 && images.length && !this.missingKey) {
        const last = images.length - 1
        this.missingKey = this.fileFor(p, p.images[last].url, last)
        this.files.delete(this.missingKey)
      }
      return { ...p, images: [...images, ...extra], thumbnail: images[0]?.url ?? p.thumbnail, variants: p.variants.map((v) => ({ ...v, thumbnail: null })) }
    })
  }

  private fileFor(p: CatalogProduct, url: string, index: number, forceHeavy = false): string {
    const extension = /\.(jpe?g|png|webp|avif|gif)(?:$|\?)/i.exec(url)?.[1].toLowerCase() ?? "jpg"
    const hash = createHash("sha256").update(url).digest("hex").slice(0, 8)
    const key = `images/${slug(p.title) || "product"}${index ? `-${index + 1}` : ""}-${hash}.${extension}`
    if (key !== this.missingKey && !this.removed.has(key) && !this.files.has(key)) {
      const heavy = forceHeavy || number(url, 40) === 3
      this.files.set(key, { size: heavy ? 1_200_000 + number(`${url}h`, 2_400_000) : 42_000 + number(url, 520_000), changedAt: this.started - (2 + number(`${url}d`, 300)) * DAY, preview: url })
    }
    return key
  }

  preview(key: string): string | null {
    return this.files.get(key)?.preview ?? null
  }

  /** "Move to Bunny": the sample then shows the product's photos on Bunny. */
  move(productId: string): void {
    this.moved.add(productId)
    this.touchedAt = Date.now()
  }

  attach(productId: string, keys: string[]): void {
    const known = this.added.get(productId) ?? []
    this.touchedAt = Date.now()
    this.added.set(productId, [...known, ...keys.filter((k) => !known.includes(k))].slice(-10))
  }

  async list(folderKey: string): Promise<StoredFolder> {
    const folders = new Set<string>()
    const files: StoredFile[] = []
    for (const [key, f] of this.files) {
      if (parentOf(key) === folderKey) files.push({ key, name: nameOf(key), size: f.size, changedAt: new Date(f.changedAt).toISOString() })
      else {
        const rest = relativeOf({ folder: folderKey }, key)
        if (rest?.includes("/")) folders.add(rest.split("/")[0])
      }
    }
    return { folders: [...folders], files }
  }

  /** Takes the size only. The content of a visitor's file is dropped here. */
  async put(key: string, content: Buffer): Promise<void> {
    this.files.set(keyIn(this.options, key), { size: content.length, changedAt: Date.now(), preview: null })
    this.uploads.push(key)
    this.touchedAt = Date.now()
    while (this.uploads.length > MAX_UPLOADS) this.files.delete(this.uploads.shift()!)
  }

  async get(): Promise<Response> {
    throw new BunnyError("not_found", "Sample files of the demo have no content", 404)
  }

  async remove(key: string): Promise<boolean> {
    this.removed.add(key)
    this.touchedAt = Date.now()
    return this.files.delete(key)
  }

  async zone(): Promise<ZoneInfo> {
    let bytes = 0
    for (const f of this.files.values()) bytes += f.size
    return { id: 1, bytes, files: this.files.size, pullZones: [{ id: 1, name: "demo-store", hostnames: ["demo-store.b-cdn.net"], optimizer: false, monthBytes: 0, monthCharges: 1.27 }] }
  }

  async traffic(_pullZone: number, from: Date, to: Date): Promise<Traffic> {
    const days: Traffic["days"] = []
    for (let t = from.getTime(); t <= to.getTime(); t += DAY) {
      const day = new Date(t).toISOString().slice(0, 10)
      const weekday = new Date(t).getUTCDay()
      const requests = Math.round((weekday === 0 || weekday === 6 ? 5200 : 7600) * (0.8 + number(day, 1000) / 2500))
      days.push({ day, requests, bytes: requests * (61_000 + number(`${day}b`, 9000)) })
    }
    const sum = (pick: (d: Traffic["days"][number]) => number) => days.reduce((n, d) => n + pick(d), 0)
    return { bytes: sum((d) => d.bytes), requests: sum((d) => d.requests), hitRate: 96.4, days }
  }

  async purge(): Promise<void> {}

  /** For the admin: which kind of picture the list can show for a sample file. */
  thumb(key: string): string | null {
    return kindOf(key) === "image" ? this.preview(key) : null
  }
}
