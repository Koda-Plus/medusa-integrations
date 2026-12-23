import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { loadProductPhotos } from "../../../../../workflows/bunny/photos"
import { respond } from "../../helpers"

/** GET /admin/bunny/products/:id: the photos of a product, where each one lives and how heavy it is. */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  await respond(req, res, () => loadProductPhotos(req.scope, String(req.params.id ?? "")))
}
