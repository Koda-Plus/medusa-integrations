import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { CATALOG_CHANGED_EVENT } from "../modules/empik/lib/constants"
import { markCatalogChanged } from "../modules/empik/lib/schedule"

/**
 * A product or variant changed: the catalog job runs within 5 to 10
 * minutes instead of waiting for the interval. Only a timestamp in memory,
 * so a batch of edits gives one run. Price and stock changes without an
 * event come with the interval run. `empik.catalog-changed` comes from the
 * admin routes, so a separate worker hears them too.
 */
export default async function empikCatalogChanged(_args: SubscriberArgs<unknown>): Promise<void> {
  markCatalogChanged()
}

export const config: SubscriberConfig = {
  event: ["product.created", "product.updated", "product.deleted", "product-variant.created", "product-variant.updated", "product-variant.deleted", "inventory-level.updated", "inventory-level.created", CATALOG_CHANGED_EVENT],
}
