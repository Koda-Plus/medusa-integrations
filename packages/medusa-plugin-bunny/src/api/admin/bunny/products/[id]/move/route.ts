import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { moveProductPhotos } from "../../../../../../workflows/bunny/photos"
import { respond } from "../../../helpers"

/** POST /admin/bunny/products/:id/move: copies the product's photos from other hosts to Bunny and points the product at them. */
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  await respond(req, res, () => moveProductPhotos(req.scope, String(req.params.id ?? "")))
}
