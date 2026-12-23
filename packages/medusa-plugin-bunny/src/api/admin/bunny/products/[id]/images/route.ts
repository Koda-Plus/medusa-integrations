import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { addPhotosToProduct } from "../../../../../../workflows/bunny/photos"
import { respond } from "../../../helpers"

/** POST /admin/bunny/products/:id/images { keys: [] }: adds photos that are already on Bunny to the end of the gallery. */
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const keys = (req.body as { keys?: unknown } | undefined)?.keys
  await respond(req, res, () => addPhotosToProduct(req.scope, String(req.params.id ?? ""), Array.isArray(keys) ? keys.filter((k): k is string => typeof k === "string") : []))
}
