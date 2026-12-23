import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { listProductPhotos } from "../../../../workflows/bunny/photos"
import { intParam, oneOf, query, respond } from "../helpers"

/** GET /admin/bunny/products?state=outside|missing|heavy&offset=&limit=: products whose photos need a look. */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const q = query(req)
  await respond(req, res, () => listProductPhotos(req.scope, { state: oneOf(q.state, ["outside", "missing", "heavy"]) || "outside", offset: intParam(q.offset, 0), limit: intParam(q.limit, 20) }))
}
