import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { loadBunnyOverview } from "../../../../workflows/bunny/photos"
import { respond, wantsFresh } from "../helpers"

/** GET /admin/bunny/overview?fresh=1: files, unused and heavy ones, where the product photos live, 30 days of traffic. */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  await respond(req, res, () => loadBunnyOverview(req.scope, wantsFresh(req)))
}
