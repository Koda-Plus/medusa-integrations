import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { missingCardsCsv } from "../../../../modules/empik/lib/offers"
import { empikSvc } from "../../../../modules/empik/lib/store"

/**
 * GET /admin/empik/missing-cards
 *
 * The variants whose EAN has no product card on Empik, as a CSV file
 * (sku;ean;title): the list to add in the Empik panel. An offer needs a
 * card, and the plugin does not create cards.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const svc = empikSvc(req.scope)
  const rows = await svc.listEmpikOffers({ demo: svc.isDemo(), card: "missing", listed: false, state: "error" }, { take: null, order: { title: "ASC" }, select: ["id", "sku", "ean", "title"] })
  res.setHeader("Content-Type", "text/csv; charset=utf-8")
  res.setHeader("Content-Disposition", 'attachment; filename="empik-missing-cards.csv"')
  res.send(missingCardsCsv(rows))
}
