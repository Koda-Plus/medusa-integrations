/** Product photos: where each one lives, moving them to Bunny, adding files from Bunny to a gallery. */
import { updateProductVariantsWorkflow, updateProductsWorkflow } from "@medusajs/medusa/core-flows"
import type { MedusaContainer } from "@medusajs/framework/types"
import type { MoveResponse, OverviewResponse, PhotoDto, PhotoTotals, PhotosFilter, ProductPhotosDto, ProductsResponse } from "../../modules/bunny/lib/contract"
import { downloadImage } from "../../modules/bunny/lib/download"
import { BunnyError, isBunnyError } from "../../modules/bunny/lib/errors"
import { FOLDER_OF, kindOf, newName } from "../../modules/bunny/lib/names"
import { checkedKey, keyFromUrl, keyIn, publicUrl, relativeOf } from "../../modules/bunny/lib/paths"
import { loadAccount, optimizerOn } from "./account"
import { loadUsage, readProducts, sameKey, type CatalogProduct, type UsageIndex } from "./catalog"
import { loadTree, thumbOf, totalsOf } from "./files"
import { runtimeOf, type BunnyRuntime, type Scope } from "./runtime"

type Sizes = { of: Map<string, number>; complete: boolean }
type ProductRow = UsageIndex["list"][number]

async function sizesOf(rt: BunnyRuntime, fresh = false): Promise<Sizes> {
  const tree = await loadTree(rt, rt.o.folder, fresh)
  return { of: new Map(tree.files.map((f) => [sameKey(f.key), f.size])), complete: tree.complete }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.toLowerCase()
  } catch {
    return ""
  }
}

function photoOf(rt: BunnyRuntime, image: { id: string | null; url: string }, sizes: Sizes, optimizer: boolean): PhotoDto {
  const key = keyFromUrl(rt.o, image.url)
  const host = hostOf(image.url)
  if (!key) return { ...image, place: rt.o.leaveHosts.includes(host) ? "left" : "outside", host, key: null, size: null, heavy: false, missing: false, thumb: image.url }
  /* A file of the same zone outside the store's folder cannot be looked up. */
  const inside = relativeOf(rt.o, key) !== null
  const size = inside ? (sizes.of.get(sameKey(key)) ?? null) : null
  const missing = inside && size === null && sizes.complete
  return { ...image, place: "bunny", host, key, size, heavy: size !== null && size > rt.o.heavyBytes, missing, thumb: missing ? null : thumbOf(rt, key, size, optimizer) }
}

function productPhotos(rt: BunnyRuntime, p: ProductRow, sizes: Sizes, optimizer: boolean): ProductPhotosDto {
  const photos = p.images.map((i) => photoOf(rt, i, sizes, optimizer))
  const count = (test: (x: PhotoDto) => boolean) => photos.filter(test).length
  return {
    id: p.id,
    title: p.title,
    status: p.status,
    photos,
    counts: { photos: photos.length, bunny: count((x) => x.place === "bunny"), outside: count((x) => x.place === "outside"), heavy: count((x) => x.heavy), missing: count((x) => x.missing) },
  }
}

export async function loadPhotos(scope: Scope, fresh = false): Promise<ProductPhotosDto[]> {
  const rt = runtimeOf(scope)
  /* The demo's files come from the products, so the products go first. */
  const usage = await loadUsage(scope, fresh)
  const [sizes, optimizer] = await Promise.all([sizesOf(rt, fresh), optimizerOn(rt)])
  return usage.list.map((p) => productPhotos(rt, p, sizes, optimizer))
}

export function photoTotals(products: ProductPhotosDto[]): PhotoTotals {
  const hosts = new Map<string, number>()
  const t: PhotoTotals = { photos: 0, onBunny: 0, outside: 0, heavy: 0, missing: 0, productsOutside: 0, productsMissing: 0, hosts: [] }
  for (const p of products) {
    t.photos += p.counts.photos
    t.onBunny += p.counts.bunny
    t.outside += p.counts.outside
    t.heavy += p.counts.heavy
    t.missing += p.counts.missing
    if (p.counts.outside) t.productsOutside += 1
    if (p.counts.missing) t.productsMissing += 1
    for (const x of p.photos) if (x.place === "outside") hosts.set(x.host, (hosts.get(x.host) ?? 0) + 1)
  }
  t.hosts = [...hosts].map(([host, photos]) => ({ host, photos })).sort((a, b) => b.photos - a.photos).slice(0, 8)
  return t
}

export async function loadBunnyOverview(scope: Scope, fresh = false): Promise<OverviewResponse> {
  const rt = runtimeOf(scope)
  const products = await loadPhotos(scope, fresh)
  const [usage, tree, account] = await Promise.all([loadUsage(scope), loadTree(rt, rt.o.folder), loadAccount(rt, fresh)])
  return {
    files: totalsOf(rt, tree, usage),
    photos: photoTotals(products),
    usage: { complete: usage.complete, products: usage.products, at: usage.at },
    account: account ? { traffic: account.traffic, zoneBytes: account.zoneBytes, zoneFiles: account.zoneFiles, monthCharges: account.monthCharges, error: account.error } : null,
    readAt: new Date().toISOString(),
  }
}

export async function listProductPhotos(scope: Scope, query: { state: PhotosFilter; offset?: number; limit?: number }): Promise<ProductsResponse> {
  const found = (await loadPhotos(scope)).filter((p) => p.counts[query.state] > 0)
  const limit = Math.min(100, Math.max(1, query.limit ?? 20))
  const offset = Math.max(0, query.offset ?? 0)
  return { products: found.slice(offset, offset + limit), count: found.length, offset, limit }
}

/** One product, read now. */
export async function loadProductPhotos(scope: Scope, id: string): Promise<ProductPhotosDto> {
  const rt = runtimeOf(scope)
  if (rt.demo) {
    const found = (await loadPhotos(scope)).find((p) => p.id === id)
    if (!found) throw new BunnyError("not_found", "There is no such product", 404)
    return found
  }
  const [sizes, optimizer, product] = await Promise.all([sizesOf(rt), optimizerOn(rt), readProduct(scope, id)])
  return productPhotos(rt, product, sizes, optimizer)
}

async function readProduct(scope: Scope, id: string): Promise<CatalogProduct> {
  const [product] = await readProducts(scope, { id }, 1)
  if (!product) throw new BunnyError("not_found", "There is no such product", 404)
  return product
}

/** The same picture in several products is copied once. */
const copies = new WeakMap<BunnyRuntime, Map<string, string>>()

/**
 * Copies the product's photos from other hosts to Bunny and points the
 * product at the copies. The old files stay where they are: past orders and
 * other systems may still show them. Photo ids stay the same, so the
 * assignment of photos to variants stays too.
 */
export async function moveProductPhotos(scope: Scope, id: string): Promise<MoveResponse> {
  const rt = runtimeOf(scope)
  if (rt.demo) {
    const before = await loadProductPhotos(scope, id)
    rt.demo.move(id)
    forgetAll(rt)
    return { product: await loadProductPhotos(scope, id), moved: before.counts.outside, failed: [], demo: true }
  }
  const product = await readProduct(scope, id)
  const known = copies.get(rt) ?? new Map<string, string>()
  copies.set(rt, known)
  const urls = [...new Set([...product.images.map((i) => i.url), product.thumbnail ?? "", ...product.variants.map((v) => v.thumbnail ?? "")])].filter((u) => u && !keyFromUrl(rt.o, u) && !rt.o.leaveHosts.includes(hostOf(u)))
  const replaced = new Map<string, string>()
  const failed: MoveResponse["failed"] = []
  for (const url of urls) {
    try {
      let copy = known.get(url)
      if (!copy) {
        const { content, type, extension } = await downloadImage(url, rt.o)
        const name = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "").replace(/\.[a-z0-9]{1,8}$/i, "") || product.title
        const key = keyIn(rt.o, `${FOLDER_OF.image}/${newName(`${name}.${extension}`)}`)
        await rt.storage.put(key, content, type)
        copy = publicUrl(rt.o, key)
        if (known.size < 5000) known.set(url, copy)
      }
      replaced.set(url, copy)
    } catch (e) {
      const message = rt.svc.mask(e instanceof Error ? e.message : e)
      failed.push({ url, code: isBunnyError(e) ? e.code : "bunny_error", message })
    }
  }
  if (replaced.size) await point(scope, id, replaced)
  forgetAll(rt)
  return { product: await loadProductPhotos(scope, id), moved: replaced.size, failed, demo: false }
}

/** Reads the product again right before the write, so a change made in the meantime stays. */
async function point(scope: Scope, id: string, replaced: Map<string, string>): Promise<void> {
  const container = scope as MedusaContainer
  const now = await readProduct(scope, id)
  const swap = (url: string | null) => (url ? (replaced.get(url) ?? url) : url)
  await updateProductsWorkflow(container).run({
    input: { products: [{ id, images: now.images.map((i) => ({ ...(i.id ? { id: i.id } : {}), url: swap(i.url)! })), ...(now.thumbnail ? { thumbnail: swap(now.thumbnail)! } : {}) }] },
  })
  const variants = now.variants.filter((v) => v.thumbnail && replaced.has(v.thumbnail)).map((v) => ({ id: v.id, thumbnail: swap(v.thumbnail)! }))
  if (variants.length) await updateProductVariantsWorkflow(container).run({ input: { product_variants: variants } })
}

function forgetAll(rt: BunnyRuntime): void {
  rt.cache.delete("usage")
  for (const key of rt.cache.keys()) if (key.startsWith("tree:")) rt.cache.delete(key)
}

/** Puts files that are already on Bunny at the end of a product's gallery. */
export async function addPhotosToProduct(scope: Scope, id: string, rawKeys: string[]): Promise<{ product: ProductPhotosDto; added: number; demo: boolean }> {
  const rt = runtimeOf(scope)
  const keys = [...new Set(rawKeys)].map((k) => checkedKey(rt.o, k))
  if (!keys.length || keys.length > 50) throw new BunnyError("invalid_path", "Choose between 1 and 50 photos", 400)
  if (keys.some((k) => kindOf(k) !== "image")) throw new BunnyError("invalid_type", "Only pictures go to a product's gallery", 400)
  if (rt.demo) await loadUsage(scope)
  const sizes = await sizesOf(rt)
  const lost = keys.find((k) => !sizes.of.has(sameKey(k)))
  if (lost && sizes.complete) throw new BunnyError("not_found", "There is no such file on Bunny", 404)
  if (rt.demo) {
    rt.demo.attach(id, keys)
    forgetAll(rt)
    return { product: await loadProductPhotos(scope, id), added: keys.length, demo: true }
  }
  const product = await readProduct(scope, id)
  const known = new Set(product.images.map((i) => keyFromUrl(rt.o, i.url)).filter(Boolean))
  const fresh = keys.filter((k) => !known.has(k)).map((k) => publicUrl(rt.o, k))
  if (fresh.length) {
    await updateProductsWorkflow(scope as MedusaContainer).run({
      input: { products: [{ id, images: [...product.images.map((i) => ({ ...(i.id ? { id: i.id } : {}), url: i.url })), ...fresh.map((url) => ({ url }))], ...(product.thumbnail ? {} : { thumbnail: fresh[0] }) }] },
    })
  }
  forgetAll(rt)
  return { product: await loadProductPhotos(scope, id), added: fresh.length, demo: false }
}
