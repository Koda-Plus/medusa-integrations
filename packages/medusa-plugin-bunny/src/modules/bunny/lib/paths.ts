import { BunnyError } from "./errors"
import type { ResolvedBunnyOptions } from "./options"

/**
 * THE FOLDER BORDER. The password opens the whole storage zone, while the
 * store may own one folder of it. Every path the plugin sends to Bunny comes
 * from `keyIn`, which refuses anything that could leave the folder or land in
 * another place than the panel shows.
 */

// eslint-disable-next-line no-control-regex
const BAD_SEGMENT = /[\u0000-\u001f\u007f\\?#%]/

type Rooted = { folder: string }

/** The path in the zone for a path inside the store's folder. */
export function keyIn(root: Rooted, relative: string): string {
  const segments = String(relative ?? "").split("/").filter(Boolean)
  const bad = segments.some((s) => s === "." || s === ".." || s !== s.trim() || BAD_SEGMENT.test(s))
  if (bad || String(relative).length > 1000) throw new BunnyError("invalid_path", "This file path is not allowed", 400)
  return [root.folder, ...segments].filter(Boolean).join("/")
}

/** The path inside the store's folder, or null when the key lies outside it. */
export function relativeOf(root: Rooted, key: string): string | null {
  if (!key || key.endsWith("/")) return null
  if (!root.folder) return key.replace(/^\/+/, "") || null
  return key.startsWith(`${root.folder}/`) ? key.slice(root.folder.length + 1) || null : null
}

/** Checks a key that came from the browser: inside the folder and written the plain way. */
export function checkedKey(root: Rooted, key: string): string {
  const rel = relativeOf(root, String(key ?? ""))
  if (!rel) throw new BunnyError("outside_folder", "This file is outside the store's folder", 400)
  return keyIn(root, rel)
}

export const parentOf = (path: string): string => path.split("/").slice(0, -1).join("/")
export const nameOf = (path: string): string => path.split("/").pop() ?? ""
export const encodePath = (path: string): string => path.split("/").map(encodeURIComponent).join("/")

type Cdn = Pick<ResolvedBunnyOptions, "cdnUrl" | "cdnAliases">

export const publicUrl = (o: Pick<Cdn, "cdnUrl">, key: string): string => `${o.cdnUrl}/${encodePath(key)}`

/** The storage key behind an address of this CDN, or null for any other address. Queries (Optimizer sizes) do not matter. */
export function keyFromUrl(o: Cdn, url: unknown): string | null {
  if (typeof url !== "string" || !url) return null
  for (const base of [o.cdnUrl, ...o.cdnAliases]) {
    if (!base || !url.toLowerCase().startsWith(`${base.toLowerCase()}/`)) continue
    const path = url.slice(base.length + 1).split(/[?#]/)[0]
    try {
      return path.split("/").map(decodeURIComponent).join("/") || null
    } catch {
      return path || null
    }
  }
  return null
}

/** Every key of this CDN mentioned in a text (a description, metadata as JSON). */
export function keysInText(o: Cdn, text: string): string[] {
  const out = new Set<string>()
  for (const base of [o.cdnUrl, ...o.cdnAliases]) {
    if (!base) continue
    const lower = text.toLowerCase()
    const needle = `${base.toLowerCase()}/`
    for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, at + needle.length)) {
      const url = /^[^\s"'<>\\)]+/.exec(text.slice(at))?.[0]
      const key = keyFromUrl(o, url)
      if (key) out.add(key)
    }
  }
  return [...out]
}
