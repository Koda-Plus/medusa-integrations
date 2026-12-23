/** The module's key in the Medusa container. `bunny` alone could collide with a store's own module. */
export const BUNNY_MODULE = "koda_bunny"

/** File keys in Medusa: a prefix tells which storage a file lives in. Keys without one belong to the fallback provider. */
export const KEY_PREFIX = "bunny:"
export const PRIVATE_PREFIX = "bunny-private:"

export const CORE_API = "https://api.bunny.net"
export const DASHBOARD_URL = "https://dash.bunny.net"

/** Storage endpoints by main region: https://bunny.net/docs/storage/http */
export const REGIONS: Record<string, string> = {
  de: "https://storage.bunnycdn.com",
  uk: "https://uk.storage.bunnycdn.com",
  ny: "https://ny.storage.bunnycdn.com",
  la: "https://la.storage.bunnycdn.com",
  sg: "https://sg.storage.bunnycdn.com",
  se: "https://se.storage.bunnycdn.com",
  br: "https://br.storage.bunnycdn.com",
  jh: "https://jh.storage.bunnycdn.com",
  syd: "https://syd.storage.bunnycdn.com",
}
export const DEFAULT_REGION = "de"

export const DEFAULT_MAX_UPLOAD_MB = 60
export const LIMIT_MAX_UPLOAD_MB = 500
export const DEFAULT_HEAVY_KB = 1024
export const DEFAULT_TIMEOUT_MS = 20_000
export const UPLOAD_TIMEOUT_MS = 180_000

/** Bunny lists 5 folders at a time per zone and answers 400 above that; the plugin stays below. */
export const MAX_PARALLEL_LISTS = 3
export const LIST_CACHE_MS = 30_000
export const USAGE_CACHE_MS = 60_000
export const STATS_CACHE_MS = 5 * 60_000

/** Above this the usage scan stops and says so, and the panel deletes nothing. */
export const MAX_SCANNED_PRODUCTS = 20_000
export const SCAN_PAGE = 500

export const PAGE_SIZE = 48
export const MAX_PAGE_SIZE = 120

/** How long a link to a private file works. */
export const PRIVATE_LINK_SECONDS = 15 * 60
/** The largest photo the plugin copies from another host. */
export const MAX_COPY_BYTES = 40 * 1024 * 1024
