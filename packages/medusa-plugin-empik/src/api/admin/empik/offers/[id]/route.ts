import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { OffersResponse } from "../../../../../modules/empik/lib/contract"
import { OFFER_FIELDS, toOfferDto } from "../../../../../modules/empik/lib/offers"
import { empikSvc } from "../../../../../modules/empik/lib/store"

/**
 * GET /admin/empik/offers/:id
 *
 * The variants of one Medusa product as Empik offers, for the product
 * widget (`:id` is the Medusa product id).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const svc = empikSvc(req.scope)
  const rows = await svc.listEmpikOffers({ product_id: req.params.id, demo: svc.isDemo() }, { take: 200, order: { title: "ASC" }, select: OFFER_FIELDS })
  const body: OffersResponse = { offers: rows.map(toOfferDto), count: rows.length, limit: 200, offset: 0 }
  res.json(body)
}
