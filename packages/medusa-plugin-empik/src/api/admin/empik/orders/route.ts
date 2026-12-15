import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { isOrderState } from "../../../../modules/empik/lib/constants"
import type { OrdersResponse } from "../../../../modules/empik/lib/contract"
import { toOrderDto } from "../../../../modules/empik/lib/orders"
import { empikSvc, orderScope, waitingFilter } from "../../../../modules/empik/lib/store"
import { ORDER_FIELDS } from "../../../../workflows/empik/orders"
import { intParam, likeOf, strParam } from "../helpers"

/**
 * GET /admin/empik/orders?state=held&view=waiting&q=abc&limit=50&offset=0
 *
 * Empik orders as the plugin stored them: statuses, lines, the Medusa
 * order, what blocks the import. `view=waiting` answers the ones a person
 * has to decide about, `view=returns` the ones with an open return. No personal data is stored or answered.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const svc = empikSvc(req.scope)
  const limit = intParam(req.query.limit, 50, 1, 200)
  const offset = intParam(req.query.offset, 0, 0, 1_000_000)
  const filters: Record<string, unknown> = orderScope(svc.getOptions())
  const and: Record<string, unknown>[] = []
  if (req.query.view === "waiting") and.push(waitingFilter())
  if (req.query.view === "returns") filters.return_open = true
  if (isOrderState(req.query.state)) filters.state = req.query.state
  const q = strParam(req.query.q)
  if (q) and.push({ $or: [{ empik_order_id: { $ilike: likeOf(q) } }, { medusa_order_id: q }] })
  if (and.length > 0) filters.$and = and
  const [rows, count] = await svc.listAndCountEmpikOrders(filters, { take: limit, skip: offset, order: { ordered_at: "DESC" }, select: ORDER_FIELDS })
  const body: OrdersResponse = { orders: rows.map(toOrderDto), count, limit, offset }
  res.json(body)
}
