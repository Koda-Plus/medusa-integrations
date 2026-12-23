/** Files on Bunny: list, search, upload, delete, purge. Reusable from your own code. */
import { LIST_CACHE_MS, MAX_PAGE_SIZE, PAGE_SIZE } from "../../modules/bunny/lib/constants"
import type { FileDto, FileSort, FileState, FileTotals, FilesResponse, UploadResponse } from "../../modules/bunny/lib/contract"
import { BunnyError } from "../../modules/bunny/lib/errors"
import { FOLDER_OF, PANEL_EXTENSIONS, contentType, extensionOf, isOwn, kindOf, newName, type FileKind } from "../../modules/bunny/lib/names"
import { checkedKey, keyIn, nameOf, parentOf, publicUrl, relativeOf } from "../../modules/bunny/lib/paths"
import type { StoredFile } from "../../modules/bunny/lib/storage"
import { bunnyImage } from "../../modules/bunny/lib/images"
import { optimizerOn } from "./account"
import { loadUsage, sameKey, usedInOrders, type UsageIndex } from "./catalog"
import { cached, forget, runtimeOf, type BunnyRuntime, type Scope } from "./runtime"

/** A zone with more folders than this is read only this far; the panel says so. */
const MAX_FOLDERS = 300
/** Without the Optimizer a larger photo is not loaded into the list. */
const MAX_THUMB_BYTES = 3 * 1024 * 1024

export interface Tree {
  files: StoredFile[]
  complete: boolean
}

/** Every file under a folder. */
export function loadTree(rt: BunnyRuntime, folderKey: string, fresh = false): Promise<Tree> {
  return cached(rt, `tree:${folderKey}`, LIST_CACHE_MS, fresh, async () => {
    const files: StoredFile[] = []
    let level = [folderKey]
    let read = 0
    while (level.length && read < MAX_FOLDERS) {
      const batch = level.slice(0, MAX_FOLDERS - read)
      const lists = await Promise.all(batch.map((f) => rt.storage.list(f, fresh)))
      read += batch.length
      const next = level.slice(batch.length)
      lists.forEach((l, i) => {
        files.push(...l.files)
        next.push(...l.folders.map((name) => [batch[i], name].filter(Boolean).join("/")))
      })
      level = next
    }
    return { files, complete: level.length === 0 }
  })
}

export function thumbOf(rt: BunnyRuntime, key: string, size: number | null, optimizer: boolean): string | null {
  if (kindOf(key) !== "image") return null
  if (rt.demo) return rt.demo.thumb(key)
  const url = publicUrl(rt.o, key)
  if (extensionOf(key) === "svg") return url
  if (optimizer) return bunnyImage(url, { width: 240 })
  return size !== null && size > MAX_THUMB_BYTES ? null : url
}

function dto(rt: BunnyRuntime, f: StoredFile, usage: UsageIndex, optimizer: boolean): FileDto {
  const kind = kindOf(f.name)
  return {
    key: f.key,
    name: f.name,
    folder: parentOf(relativeOf(rt.o, f.key) ?? ""),
    size: f.size,
    changedAt: f.changedAt,
    kind,
    url: publicUrl(rt.o, f.key),
    open: rt.demo ? rt.demo.preview(f.key) : publicUrl(rt.o, f.key),
    thumb: thumbOf(rt, f.key, f.size, optimizer),
    heavy: kind === "image" && f.size > rt.o.heavyBytes,
    own: isOwn(f.name),
    uses: usage.uses.get(sameKey(f.key)) ?? [],
  }
}

export function totalsOf(rt: BunnyRuntime, tree: Tree, usage: UsageIndex): FileTotals {
  const totals: FileTotals = { files: tree.files.length, bytes: 0, images: 0, documents: 0, unused: 0, heavy: 0, complete: tree.complete }
  for (const f of tree.files) {
    totals.bytes += f.size
    const kind = kindOf(f.name)
    if (kind === "image") totals.images += 1
    if (kind === "document") totals.documents += 1
    if (kind === "image" && f.size > rt.o.heavyBytes) totals.heavy += 1
    if (usage.complete && !usage.uses.has(sameKey(f.key))) totals.unused += 1
  }
  return totals
}

export interface FilesQuery {
  folder?: string
  q?: string
  kind?: FileKind | ""
  state?: FileState | ""
  sort?: FileSort
  offset?: number
  limit?: number
  fresh?: boolean
}

const SORTS: Record<FileSort, (a: StoredFile, b: StoredFile) => number> = {
  newest: (a, b) => (b.changedAt ?? "").localeCompare(a.changedAt ?? "") || a.name.localeCompare(b.name),
  largest: (a, b) => b.size - a.size,
  name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
}

/**
 * One folder; with a search or a filter also everything under it. The top
 * folder, and any folder that holds only folders, shows the files under it
 * too: Medusa sorts uploads into `images` and `documents`, so it would open empty.
 */
export async function listBunnyFiles(scope: Scope, query: FilesQuery = {}): Promise<FilesResponse> {
  const rt = runtimeOf(scope)
  const folder = relativeOf({ folder: "" }, query.folder ?? "") ?? ""
  const folderKey = keyIn(rt.o, folder)
  const usage = await loadUsage(scope, query.fresh)
  const [here, tree, optimizer] = await Promise.all([rt.storage.list(folderKey, query.fresh), loadTree(rt, folderKey, query.fresh), optimizerOn(rt)])
  const q = (query.q ?? "").trim().toLowerCase()
  const narrowed = Boolean(q || query.kind || query.state)
  const deep = narrowed || !folder || !here.files.length
  const used = (f: StoredFile) => usage.uses.get(sameKey(f.key))
  const found = (deep ? tree.files : here.files).filter((f) => {
    if (query.kind && kindOf(f.name) !== query.kind) return false
    if (query.state === "used" && !used(f)) return false
    if (query.state === "unused" && (!usage.complete || used(f))) return false
    if (query.state === "heavy" && !(kindOf(f.name) === "image" && f.size > rt.o.heavyBytes)) return false
    /* Also by what uses the file: "backpack" finds its photos whatever they are called. */
    return !q || f.name.toLowerCase().includes(q) || Boolean(used(f)?.some((u) => u.title.toLowerCase().includes(q)))
  })
  found.sort(SORTS[query.sort ?? "newest"] ?? SORTS.newest)
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? PAGE_SIZE))
  const offset = Math.max(0, query.offset ?? 0)
  return {
    folder,
    folders: narrowed ? [] : [...here.folders].sort((a, b) => a.localeCompare(b)).map((name) => ({ name, path: [folder, name].filter(Boolean).join("/") })),
    files: found.slice(offset, offset + limit).map((f) => dto(rt, f, usage, optimizer)),
    count: found.length,
    offset,
    limit,
    totals: totalsOf(rt, tree, usage),
    usage: { complete: usage.complete, products: usage.products, at: usage.at },
  }
}

function forgetTrees(rt: BunnyRuntime): void {
  for (const key of rt.cache.keys()) if (key.startsWith("tree:")) rt.cache.delete(key)
}

/** Without a folder the file goes where the file provider puts its kind: photos to `images`, PDFs to `documents`. */
export async function uploadToBunny(scope: Scope, file: { folder?: string; name: string; type?: string; content: Buffer }): Promise<UploadResponse> {
  const rt = runtimeOf(scope)
  if (!PANEL_EXTENSIONS.includes(extensionOf(file.name))) throw new BunnyError("invalid_type", "This kind of file is not allowed. Photos, documents, videos and ZIP archives are.", 400)
  if (!file.content.length) throw new BunnyError("empty", "The file is empty", 400)
  if (file.content.length > rt.o.maxUploadBytes) throw new BunnyError("too_large", "The file is too large", 413, { mb: Math.round(rt.o.maxUploadBytes / 1024 / 1024) })
  const key = keyIn(rt.o, `${file.folder || FOLDER_OF[kindOf(file.name)]}/${newName(file.name)}`)
  await rt.storage.put(key, file.content, contentType(file.type))
  forgetTrees(rt)
  return { key, url: publicUrl(rt.o, key), demo: Boolean(rt.demo) }
}

/** Deletes one file nothing uses. The use is read again right before, never from the cache. */
export async function deleteFromBunny(scope: Scope, rawKey: string): Promise<{ deleted: boolean; purged: boolean }> {
  const rt = runtimeOf(scope)
  const key = checkedKey(rt.o, rawKey)
  if (!rt.o.allowDelete) throw new BunnyError("delete_off", "Deleting is off here: this database may not know what the live store uses", 403)
  if (rt.o.deleteOnlyOwn && !isOwn(nameOf(key))) throw new BunnyError("foreign_file", "This file was not uploaded by the store. Delete it in the bunny.net dashboard.", 403)
  const usage = await loadUsage(scope, true)
  const use = usage.uses.get(sameKey(key))?.[0]
  if (use) throw new BunnyError("in_use", `The file is used by "${use.title}"`, 409, { title: use.title })
  if (!usage.complete) throw new BunnyError("usage_unknown", "The plugin could not check everything that may use this file", 409)
  if (!rt.demo) {
    const urls = [rt.o.cdnUrl, ...rt.o.cdnAliases].flatMap((base) => [`${base}/${key}`, publicUrl({ cdnUrl: base }, key)])
    if (await usedInOrders(scope, [...new Set(urls)])) throw new BunnyError("in_orders", "Past orders show this photo", 409)
  }
  const deleted = await rt.storage.remove(key)
  forgetTrees(rt)
  /* The CDN keeps serving a deleted file until its copy expires. */
  const purged = await purgeQuietly(rt, publicUrl(rt.o, key))
  return { deleted, purged }
}

async function purgeQuietly(rt: BunnyRuntime, url: string): Promise<boolean> {
  if (!rt.account) return false
  try {
    await rt.account.purge(url)
    return true
  } catch (e) {
    rt.svc.getLogger().warn(`[bunny] The CDN copy was not purged: ${rt.svc.mask(e instanceof Error ? e.message : e)}`)
    return false
  }
}

/** Drops the CDN copies of one file, or of a folder with everything under it. */
export async function purgeBunny(scope: Scope, target: { key?: string; folder?: string }): Promise<{ url: string; demo: boolean }> {
  const rt = runtimeOf(scope)
  if (!rt.account) throw new BunnyError("forbidden", "Purging the cache needs an API key", 409)
  const key = target.key ? checkedKey(rt.o, target.key) : keyIn(rt.o, target.folder ?? "")
  const url = target.key ? publicUrl(rt.o, key) : `${key ? publicUrl(rt.o, key) : rt.o.cdnUrl}/*`
  await rt.account.purge(url)
  forget(rt, "traffic")
  return { url, demo: Boolean(rt.demo) }
}
