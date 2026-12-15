import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { isOfferState } from "../../../../modules/empik/lib/constants"
import type { OffersResponse } from "../../../../modules/empik/lib/contract"
import { OFFER_FIELDS, toOfferDto } from "../../../../modules/empik/lib/offers"
import { empikSvc } from "../../../../modules/empik/lib/store"
import { intParam, likeOf, strParam } from "../helpers"

/**
 * GET /admin/empik/offers?state=error&q=shirt&limit=50&offset=0
 *
 * The variants as Empik offers, with their state and problems. `q` matches
 * the title, the SKU, the EAN or the variant id; `card=missing` the ones
 * without an Empik product card.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const svc = empikSvc(req.scope)
  const limit = intParam(req.query.limit, 50, 1, 200)
  const offset = intParam(req.query.offset, 0, 0, 1_000_000)
  const filters: Record<string, unknown> = { demo: svc.isDemo() }
  if (isOfferState(req.query.state)) filters.state = req.query.state
  if (req.query.card === "missing") Object.assign(filters, { card: "missing", listed: false })
  const q = strParam(req.query.q)
  if (q) filters.$or = [{ title: { $ilike: likeOf(q) } }, { sku: { $ilike: likeOf(q) } }, { ean: q }, { variant_id: q }]
  const [rows, count] = await svc.listAndCountEmpikOffers(filters, { take: limit, skip: offset, order: { title: "ASC" }, select: OFFER_FIELDS })
  const body: OffersResponse = { offers: rows.map(toOfferDto), count, limit, offset }
  res.json(body)
}
