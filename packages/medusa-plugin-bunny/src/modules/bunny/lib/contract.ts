/**
 * What the admin routes answer: the DTOs shared by the server and the admin
 * bundle. No runtime imports. Nothing here carries a password or an API key.
 */
import type { FileKind } from "./names"

export type BunnyMode = "live" | "demo" | "unconfigured"

export interface StatusResponse {
  mode: BunnyMode
  configured: boolean
  /** Options that are not set yet. */
  missing: string[]
  /** Medusa's file module runs on this plugin's provider, so new product photos go to Bunny by themselves. */
  provider: boolean
  options: {
    zone: string
    region: string
    folder: string
    cdnUrl: string
    cdnAliases: string[]
    privateFiles: "zone" | "fallback" | "off"
    backendUrl: string
    apiKey: boolean
    deleteOnlyOwn: boolean
    allowDelete: boolean
    maxUploadBytes: number
    heavyBytes: number
    leaveHosts: string[]
    usageSources: number
    timeoutMs: number
  }
  /** What the panel's upload field accepts. */
  extensions: string[]
  dashboardUrl: string
}

export type UseKind = "product" | "variant" | "category" | "collection" | "order" | "other"
export type UsePlace = "gallery" | "thumbnail" | "text" | "other"

/** One place in the store that shows or links the file. */
export interface FileUse {
  kind: UseKind
  place: UsePlace
  title: string
  /** Admin path without /app. */
  href: string | null
}

export interface FileDto {
  key: string
  name: string
  /** Folder inside the store's folder, "" at the top. */
  folder: string
  size: number
  changedAt: string | null
  kind: FileKind
  /** The public address, to copy. */
  url: string
  /** What "Open" opens; null when there is nothing to open (sample files of the demo). */
  open: string | null
  /** A small picture for the list; null for documents and for photos too large to load without the Optimizer. */
  thumb: string | null
  heavy: boolean
  /** Uploaded by this store: the panel may delete it. */
  own: boolean
  uses: FileUse[]
}

export type FileState = "used" | "unused" | "heavy"
export type FileSort = "newest" | "largest" | "name"

export interface FilesResponse {
  folder: string
  folders: Array<{ name: string; path: string }>
  files: FileDto[]
  count: number
  offset: number
  limit: number
  /** Counters over the current folder and everything under it. */
  totals: FileTotals
  usage: UsageInfo
}

export interface FileTotals {
  files: number
  bytes: number
  images: number
  documents: number
  unused: number
  heavy: number
  /** False when the storage has more folders than the plugin reads. */
  complete: boolean
}

export interface UsageInfo {
  /** False when the scan stopped early: then nothing is called unused and nothing can be deleted. */
  complete: boolean
  products: number
  at: string
}

export interface PhotoTotals {
  /** Photos in product galleries. */
  photos: number
  onBunny: number
  outside: number
  heavy: number
  /** Photos whose address points to Bunny while the file is not there: shoppers see a broken picture. */
  missing: number
  productsOutside: number
  productsMissing: number
  hosts: Array<{ host: string; photos: number }>
}

export interface TrafficResponse {
  bytes: number
  requests: number
  hitRate: number
  days: Array<{ day: string; bytes: number; requests: number }>
}

export interface OverviewResponse {
  files: FileTotals
  photos: PhotoTotals
  usage: UsageInfo
  /** Null without an API key. */
  account: {
    traffic: TrafficResponse | null
    zoneBytes: number | null
    zoneFiles: number | null
    monthCharges: number | null
    /** A plain sentence when bunny.net refused or did not answer. */
    error: { code: string; message: string } | null
  } | null
  readAt: string
}

export type PhotoPlace = "bunny" | "outside" | "left"
export interface PhotoDto {
  id: string | null
  url: string
  place: PhotoPlace
  host: string
  key: string | null
  size: number | null
  heavy: boolean
  missing: boolean
  thumb: string | null
}

export type PhotosFilter = "outside" | "missing" | "heavy"
export interface ProductPhotosDto {
  id: string
  title: string
  status: string
  photos: PhotoDto[]
  counts: { photos: number; bunny: number; outside: number; heavy: number; missing: number }
}

export interface ProductsResponse {
  products: ProductPhotosDto[]
  count: number
  offset: number
  limit: number
}

export interface MoveResponse {
  product: ProductPhotosDto
  moved: number
  failed: Array<{ url: string; code: string; message: string }>
  demo: boolean
}

export interface UploadResponse {
  key: string
  url: string
  demo: boolean
}
