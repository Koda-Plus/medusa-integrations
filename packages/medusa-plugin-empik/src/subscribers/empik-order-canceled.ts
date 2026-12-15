import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { markCatalogChanged } from "../modules/empik/lib/schedule"
import { empikSvc } from "../modules/empik/lib/store"
import { queueCancel } from "../workflows/empik/orders"
import { errorText } from "../workflows/empik/runtime"

/**
 * The store cancelled an order imported from Empik: the cancellation waits
 * for the orderStatus writer. Not when Empik cancelled it first: nothing
 * goes back. Empik never puts the stock back by itself, so the catalog run
 * comes sooner and sends the released stock. A no-op for any other order.
 * Never throws.
 */
export default async function empikOrderCanceled({ event: { data }, container }: SubscriberArgs<{ id: string }>): Promise<void> {
  if (!data?.id) return
  try {
    markCatalogChanged()
    await queueCancel(container, data.id)
  } catch (err) {
    empikSvc(container).getLogger().error(`[empik] order.canceled ${data.id}: ${errorText(err)}`)
  }
}

export const config: SubscriberConfig = {
  event: "order.canceled",
  context: { subscriberId: "empik-order-canceled" },
}
