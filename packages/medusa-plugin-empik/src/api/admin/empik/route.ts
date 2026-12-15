import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { timeOf } from "../../../modules/empik/lib/schedule"
import { buildStatus, countNoCard, countOffers, countOrders, countReturns, countWaiting, empikSvc, shopReasons } from "../../../modules/empik/lib/store"
import { ORDERS_RUN } from "../../../workflows/empik/orders"
import { CATALOG_RUN } from "../../../workflows/empik/sync-catalog"
import { writerDtos } from "../../../workflows/empik/writers"

/**
 * GET /admin/empik
 *
 * The whole status of the Empik page in one call: what the connection still
 * needs, the options in use, the writers and the offer and order counters.
 * The API key never leaves the server, only whether one is set.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const svc = empikSvc(req.scope)
  const [offers, orders, noCard, returns, waiting, reasons, writers, runs] = await Promise.all([
    countOffers(svc),
    countOrders(svc),
    countNoCard(svc),
    countReturns(svc),
    countWaiting(svc),
    shopReasons(svc),
    writerDtos(svc),
    svc.listEmpikWriters({ id: [CATALOG_RUN, ORDERS_RUN] }, { take: 2, select: ["id", "last_run_at"] }),
  ])
  const at = (id: string) => {
    const last = timeOf(runs.find((r) => r.id === id)?.last_run_at)
    return last === null ? null : new Date(last).toISOString()
  }
  res.json(buildStatus(svc.getOptions(), { offers, orders, noCard, returns, waiting, shopReasons: reasons, writers, lastCatalogRunAt: at(CATALOG_RUN), lastOrdersRunAt: at(ORDERS_RUN) }))
}
