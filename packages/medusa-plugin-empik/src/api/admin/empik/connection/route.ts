import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { checkConnection, empikSvc } from "../../../../modules/empik/lib/store"

/**
 * GET /admin/empik/connection
 *
 * Checks the API key on demand with `GET /api/account`: the shop
 * name and whether it is open, the carriers and logistic classes of Empik. A read: nothing changes on Empik or in Medusa. Always 200,
 * the answer says whether the check passed, so the page can show why not.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const svc = empikSvc(req.scope)
  res.json(await checkConnection(svc.getOptions(), svc.getLogger()))
}
