import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { buildStatus } from "./helpers"

/** GET /admin/bunny: the mode, what is missing and the options in use. No request to Bunny. */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  res.json(buildStatus(req.scope))
}
