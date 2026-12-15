/**
 * THE MEDUSA SIDE OF THE CATALOG: every variant of the products in one
 * sales channel, with the calculated price of one region and the stock of
 * the channel's locations. Read through Query in passes of 200 products and
 * 500 variants.
 *
 * ANY FAILED PASS FAILS THE RUN. Sending guessed prices or stock to a
 * marketplace is worse than sending nothing this time.
 *
 *   region         `catalog.regionId`, or the oldest region in PLN
 *   sales channel  `catalog.salesChannelId`, or the default channel of the store
 *   products       linked to that channel (`product_sales_channel`)
 *   price          `calculated_price` for the region; a net price gets the
 *                  Polish VAT rates from the tax module
 *   stock          `product_variant_inventory_items` over the channel's
 *                  locations (`sales_channel_locations`)
 */

import { QueryContext } from "@medusajs/framework/utils"
import { COUNTRY, CURRENCY } from "../../modules/empik/lib/constants"
import { grossFromNet, ratesByItem, type TaxLineLite } from "../../modules/empik/lib/net-price"
import type { ResolvedEmpikOptions } from "../../modules/empik/lib/options"
import type { CatalogVariant } from "../../modules/empik/lib/offer-payload"
import { availabilityByVariant, type InventoryLinkInput } from "../../modules/empik/lib/stock"
import { chunks, type QueryLike } from "./runtime"

export type CatalogErrorCode = "region_not_found" | "region_wrong_currency" | "no_region" | "no_sales_channel" | "sales_channel_not_found"

/** A setup problem: the run fails with a code the admin can explain. */
export class CatalogError extends Error {
  readonly code: CatalogErrorCode
  constructor(code: CatalogErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

export interface EmpikCatalog {
  regionId: string
  salesChannelId: string
  currency: string
  variants: CatalogVariant[]
}

interface ProductRecord {
  id: string
  title?: string | null
  status?: string | null
  type_id?: string | null
  variants?: Array<VariantRecord | null> | null
}

interface VariantRecord {
  id: string
  sku?: string | null
  title?: string | null
  ean?: string | null
  barcode?: string | null
  manage_inventory?: boolean | null
}

interface PriceRecord {
  id: string
  calculated_price?: { calculated_amount?: number | string | null; is_calculated_price_tax_inclusive?: boolean | null } | null
}

/** The tax module, as the catalog needs it: the lines Medusa would put in a Polish cart. */
export interface TaxLinesLike {
  getTaxLines(
    items: Array<{ id: string; product_id: string; product_type_id: string | null; quantity: number; unit_price: number; currency_code: string }>,
    context: { address: { country_code: string } },
  ): Promise<TaxLineLite[]>
}

const PRODUCT_PAGE = 200
const VARIANT_PAGE = 500
const LINK_PAGE = 1000
const CEILING = 500_000

function s(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null
}

function n(v: unknown): number | null {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : Number.NaN
  return Number.isFinite(x) ? x : null
}

export async function resolveRegion(query: QueryLike, o: ResolvedEmpikOptions): Promise<string> {
  const currency = CURRENCY
  if (o.catalog.regionId) {
    const { data } = await query.graph({ entity: "region", fields: ["id", "currency_code"], filters: { id: o.catalog.regionId } })
    const region = (data as Array<{ id: string; currency_code?: string | null }>)[0]
    if (!region) throw new CatalogError("region_not_found", `The region ${o.catalog.regionId} (catalog.regionId) does not exist.`)
    if (String(region.currency_code ?? "").toLowerCase() !== currency) throw new CatalogError("region_wrong_currency", `The region ${region.id} is not in ${currency.toUpperCase()}, the currency of Empik.`)
    return region.id
  }
  const { data } = await query.graph({
    entity: "region",
    fields: ["id"],
    filters: { currency_code: currency },
    pagination: { take: 1, order: { created_at: "ASC" } },
  })
  const region = (data as Array<{ id: string }>)[0]
  if (!region) throw new CatalogError("no_region", `No region in ${currency.toUpperCase()}: create one or set catalog.regionId.`)
  return region.id
}

export async function resolveSalesChannel(query: QueryLike, o: ResolvedEmpikOptions): Promise<string> {
  if (o.catalog.salesChannelId) {
    const { data } = await query.graph({ entity: "sales_channel", fields: ["id"], filters: { id: o.catalog.salesChannelId } })
    if (data.length === 0) throw new CatalogError("sales_channel_not_found", `The sales channel ${o.catalog.salesChannelId} (catalog.salesChannelId) does not exist.`)
    return o.catalog.salesChannelId
  }
  const { data } = await query.graph({ entity: "store", fields: ["id", "default_sales_channel_id"], pagination: { take: 1 } })
  const id = s((data as Array<{ default_sales_channel_id?: string | null }>)[0]?.default_sales_channel_id)
  if (!id) throw new CatalogError("no_sales_channel", "The store has no default sales channel: set catalog.salesChannelId.")
  return id
}

async function productIdsInChannel(query: QueryLike, salesChannelId: string): Promise<string[]> {
  const ids: string[] = []
  for (let skip = 0; skip < CEILING; skip += LINK_PAGE) {
    const { data } = await query.graph({
      entity: "product_sales_channel",
      fields: ["product_id"],
      filters: { sales_channel_id: salesChannelId },
      /* A stable order, or OFFSET pages may skip products. */
      pagination: { skip, take: LINK_PAGE, order: { product_id: "ASC" } },
    })
    for (const row of data as Array<{ product_id?: string | null }>) {
      const id = s(row.product_id)
      if (id) ids.push(id)
    }
    if (data.length < LINK_PAGE) break
  }
  return [...new Set(ids)].sort()
}

/** The stock locations of the channel. None linked: nothing counts, as in the store, where such a variant cannot be bought. */
async function channelLocations(query: QueryLike, salesChannelId: string): Promise<Set<string>> {
  const { data } = await query.graph({
    entity: "sales_channel_locations",
    fields: ["stock_location_id"],
    filters: { sales_channel_id: salesChannelId },
  })
  return new Set((data as Array<{ stock_location_id?: string | null }>).map((l) => String(l.stock_location_id ?? "")).filter(Boolean))
}

async function inventoryLinks(query: QueryLike, variantIds: readonly string[]): Promise<InventoryLinkInput[]> {
  const links: InventoryLinkInput[] = []
  for (const part of chunks(variantIds, VARIANT_PAGE)) {
    const { data } = await query.graph({
      entity: "product_variant_inventory_items",
      fields: ["variant_id", "required_quantity", "inventory.id", "inventory.location_levels.location_id", "inventory.location_levels.available_quantity", "inventory.location_levels.stocked_quantity", "inventory.location_levels.reserved_quantity"],
      filters: { variant_id: part },
    })
    links.push(...(data as InventoryLinkInput[]))
  }
  return links
}

export async function loadEmpikCatalog(query: QueryLike, o: ResolvedEmpikOptions, taxes: TaxLinesLike | null = null): Promise<EmpikCatalog> {
  const regionId = await resolveRegion(query, o)
  const salesChannelId = await resolveSalesChannel(query, o)
  const currency = CURRENCY
  const productIds = await productIdsInChannel(query, salesChannelId)

  const variants: CatalogVariant[] = []
  const typeOf = new Map<string, string | null>()
  for (const part of chunks(productIds, PRODUCT_PAGE)) {
    const { data } = await query.graph({
      entity: "product",
      fields: [
        "id",
        "title",
        "status",
        "type_id",
        "variants.id",
        "variants.sku",
        "variants.title",
        "variants.ean",
        "variants.barcode",
        "variants.manage_inventory",
      ],
      filters: { id: part },
    })
    for (const p of data as ProductRecord[]) {
      typeOf.set(p.id, s(p.type_id))
      const list = (p.variants ?? []).filter((v): v is VariantRecord => Boolean(v?.id))
      for (const v of list) {
        variants.push({
          id: v.id,
          sku: s(v.sku),
          title: s(v.title),
          ean: s(v.ean) ?? s(v.barcode),
          manageInventory: v.manage_inventory !== false,
          productId: p.id,
          productTitle: s(p.title),
          productStatus: s(p.status),
          multiVariant: list.length > 1,
          price: null,
          available: undefined,
        })
      }
    }
  }

  const byId = new Map(variants.map((v) => [v.id, v]))
  const ids = [...byId.keys()]

  for (const part of chunks(ids, VARIANT_PAGE)) {
    const { data } = await query.graph({
      entity: "product_variant",
      fields: ["id", "calculated_price.calculated_amount", "calculated_price.is_calculated_price_tax_inclusive"],
      filters: { id: part },
      context: { calculated_price: QueryContext({ region_id: regionId, currency_code: currency }) },
    })
    for (const raw of data as PriceRecord[]) {
      const v = byId.get(raw.id)
      const cp = raw.calculated_price
      if (!v || !cp) continue
      const amount = n(cp.calculated_amount)
      if (amount !== null) v.price = { amount, taxInclusive: cp.is_calculated_price_tax_inclusive === true }
    }
  }

  /* Net prices (a B2B store): Empik shows gross, so add the Polish VAT the way the store routes do. */
  const net = variants.filter((v) => v.price !== null && !v.price.taxInclusive)
  if (taxes && net.length > 0) {
    for (const part of chunks(net, VARIANT_PAGE)) {
      /* A failing tax module leaves the prices net: those variants get a problem and are not sent. */
      const lines = await taxes
        .getTaxLines(
          part.map((v) => ({ id: v.id, product_id: v.productId, product_type_id: typeOf.get(v.productId) ?? null, quantity: 1, unit_price: v.price?.amount ?? 0, currency_code: currency })),
          { address: { country_code: COUNTRY } },
        )
        .catch((): TaxLineLite[] => [])
      const rates = ratesByItem(lines)
      for (const v of part) {
        const own = rates.get(v.id)
        if (v.price && own && own.length > 0) v.price = { amount: grossFromNet(v.price.amount, own), taxInclusive: true }
      }
    }
  }

  const locations = await channelLocations(query, salesChannelId)
  const links = await inventoryLinks(query, ids)
  const available = availabilityByVariant(links, locations)
  for (const v of variants) v.available = available.get(v.id)

  return { regionId, salesChannelId, currency, variants }
}

/** The variant of a SKU and what the store can still sell of it; null units for a variant that never runs out. */
export interface SkuStock {
  variantId: string
  available: number | null
}

/** The variants behind the SKUs of Empik orders, with the stock of the channel now. */
export async function variantsBySku(query: QueryLike, skus: readonly string[], salesChannelId: string): Promise<Map<string, SkuStock>> {
  const out = new Map<string, SkuStock>()
  const wanted = [...new Set(skus)]
  if (wanted.length === 0) return out
  const managed: string[] = []
  const skuOf = new Map<string, string>()
  for (const part of chunks(wanted, VARIANT_PAGE)) {
    const { data } = await query.graph({ entity: "product_variant", fields: ["id", "sku", "manage_inventory", "allow_backorder"], filters: { sku: part } })
    for (const v of data as Array<{ id: string; sku?: string | null; manage_inventory?: boolean | null; allow_backorder?: boolean | null }>) {
      const sku = s(v.sku)
      if (!sku) continue
      const endless = v.manage_inventory === false || v.allow_backorder === true
      out.set(sku, { variantId: v.id, available: endless ? null : 0 })
      if (!endless) managed.push(v.id)
      skuOf.set(v.id, sku)
    }
  }
  if (managed.length === 0) return out
  const locations = await channelLocations(query, salesChannelId)
  const available = availabilityByVariant(await inventoryLinks(query, managed), locations)
  for (const id of managed) out.set(String(skuOf.get(id)), { variantId: id, available: Math.max(0, Math.floor(available.get(id) ?? 0)) })
  return out
}
