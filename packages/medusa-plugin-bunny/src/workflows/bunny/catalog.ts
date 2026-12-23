/**
 * What in the store uses which file. Read from Medusa with query.graph, so it
 * needs no table and no SQL: product galleries and thumbnails, version
 * thumbnails, addresses pasted into descriptions and metadata, categories,
 * collections, and the `usageSources` a store adds for its own modules.
 */
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { MAX_SCANNED_PRODUCTS, SCAN_PAGE, USAGE_CACHE_MS } from "../../modules/bunny/lib/constants"
import type { FileUse, UsageInfo } from "../../modules/bunny/lib/contract"
import { keyFromUrl, keysInText } from "../../modules/bunny/lib/paths"
import { cached, resolve, runtimeOf, type BunnyRuntime, type Scope } from "./runtime"

type Row = Record<string, unknown>
type Graph = { graph(input: { entity: string; fields: string[]; filters?: Row; pagination?: Row }): Promise<{ data: Row[] }> }

export interface CatalogProduct {
  id: string
  title: string
  status: string
  thumbnail: string | null
  images: Array<{ id: string | null; url: string }>
  /** Description and metadata, kept only while the index is built. */
  text: string
  variants: Array<{ id: string; title: string; thumbnail: string | null; text: string }>
}

export interface UsageIndex extends UsageInfo {
  uses: Map<string, FileUse[]>
  list: Array<Omit<CatalogProduct, "text" | "variants">>
}

const str = (v: unknown): string => (typeof v === "string" ? v : "")
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter((x): x is Row => Boolean(x) && typeof x === "object") : [])
const json = (v: unknown): string => (v && typeof v === "object" ? JSON.stringify(v) : "")

/** The same name typed on a Mac and on Windows can differ in bytes. */
export const sameKey = (key: string): string => key.normalize("NFC")

export const graphOf = (scope: Scope): Graph => resolve<Graph>(scope, ContainerRegistrationKeys.QUERY)

const PRODUCT_FIELDS = ["id", "title", "status", "thumbnail", "description", "metadata", "images.id", "images.url", "images.rank", "variants.id", "variants.title", "variants.thumbnail", "variants.metadata"]

export function productOf(raw: Row): CatalogProduct {
  const images = rows(raw.images)
    .filter((i) => str(i.url))
    .sort((a, b) => Number(a.rank ?? 0) - Number(b.rank ?? 0))
    .map((i) => ({ id: str(i.id) || null, url: str(i.url) }))
  return {
    id: str(raw.id),
    title: str(raw.title),
    status: str(raw.status),
    thumbnail: str(raw.thumbnail) || null,
    images,
    text: `${str(raw.description)} ${json(raw.metadata)}`,
    variants: rows(raw.variants).map((v) => ({ id: str(v.id), title: str(v.title), thumbnail: str(v.thumbnail) || null, text: json(v.metadata) })),
  }
}

export async function readProducts(scope: Scope, filters: Row = {}, take = SCAN_PAGE, skip = 0): Promise<CatalogProduct[]> {
  const { data } = await graphOf(scope).graph({ entity: "product", fields: PRODUCT_FIELDS, filters, pagination: { take, skip, order: { id: "ASC" } } })
  return data.map(productOf)
}

export async function loadUsage(scope: Scope, fresh = false): Promise<UsageIndex> {
  const rt = runtimeOf(scope)
  return cached(rt, "usage", USAGE_CACHE_MS, fresh, () => scan(scope, rt))
}

async function scan(scope: Scope, rt: BunnyRuntime): Promise<UsageIndex> {
  const uses = new Map<string, FileUse[]>()
  const add = (key: string | null, use: FileUse) => {
    if (!key) return
    const at = sameKey(key)
    const list = uses.get(at) ?? []
    if (!list.some((u) => u.kind === use.kind && u.href === use.href && u.place === use.place && u.title === use.title)) list.push(use)
    uses.set(at, list)
  }
  const list: UsageIndex["list"] = []
  let complete = true
  for (let skip = 0; ; skip += SCAN_PAGE) {
    if (skip >= MAX_SCANNED_PRODUCTS) {
      complete = false
      break
    }
    const page = await readProducts(scope, {}, SCAN_PAGE, skip)
    const products = rt.demo ? rt.demo.sync(page, skip === 0) : page
    for (const p of products) {
      const use = (kind: "product" | "variant", place: FileUse["place"], title = p.title): FileUse => ({ kind, place, title, href: `/products/${p.id}` })
      for (const image of p.images) add(keyFromUrl(rt.o, image.url), use("product", "gallery"))
      add(keyFromUrl(rt.o, p.thumbnail), use("product", "thumbnail"))
      for (const key of keysInText(rt.o, p.text)) add(key, use("product", "text"))
      for (const v of p.variants) {
        add(keyFromUrl(rt.o, v.thumbnail), use("variant", "thumbnail", `${p.title}, ${v.title}`))
        for (const key of keysInText(rt.o, v.text)) add(key, use("variant", "text", `${p.title}, ${v.title}`))
      }
      list.push({ id: p.id, title: p.title, status: p.status, thumbnail: p.thumbnail, images: p.images })
    }
    if (page.length < SCAN_PAGE) break
  }
  const groups: Array<{ entity: string; fields: string[]; kind: "category" | "collection"; name: string; href: string }> = [
    { entity: "product_category", fields: ["id", "name", "description", "metadata"], kind: "category", name: "name", href: "/categories/" },
    { entity: "product_collection", fields: ["id", "title", "metadata"], kind: "collection", name: "title", href: "/collections/" },
  ]
  for (const g of groups) {
    for (let skip = 0; skip < MAX_SCANNED_PRODUCTS; skip += SCAN_PAGE) {
      const { data } = await graphOf(scope).graph({ entity: g.entity, fields: g.fields, pagination: { take: SCAN_PAGE, skip, order: { id: "ASC" } } })
      for (const row of data) {
        for (const key of keysInText(rt.o, `${str(row.description)} ${json(row.metadata)}`)) add(key, { kind: g.kind, place: "text", title: str(row[g.name]), href: `${g.href}${str(row.id)}` })
      }
      if (data.length < SCAN_PAGE) break
    }
  }
  for (const source of rt.o.usageSources) {
    try {
      for (const entry of await source(scope)) add(keyFromUrl(rt.o, entry.url), { kind: "other", place: "other", title: entry.title, href: entry.href ?? null })
    } catch (e) {
      /* An unknown answer is not "unused": without it nothing may be deleted. */
      complete = false
      rt.svc.getLogger().warn(`[bunny] A usage source failed: ${rt.svc.mask(e instanceof Error ? e.message : e)}`)
    }
  }
  return { uses, list, complete, products: list.length, at: new Date().toISOString() }
}

/** Orders keep the address of the photo a shopper saw; a deleted file would break the picture in old orders. */
export async function usedInOrders(scope: Scope, urls: string[]): Promise<boolean> {
  const { data } = await graphOf(scope).graph({ entity: "order_line_item", fields: ["id"], filters: { thumbnail: urls }, pagination: { take: 1, skip: 0 } })
  return data.length > 0
}
