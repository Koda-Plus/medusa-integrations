import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { purgeBunny } from "../../../../workflows/bunny/files"
import { respond, strParam } from "../helpers"

/** POST /admin/bunny/purge { key } or { folder }: drops the CDN copies. Needs the API key. */
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const body = (req.body ?? {}) as Record<string, unknown>
  await respond(req, res, () => purgeBunny(req.scope, { key: strParam(body.key), folder: strParam(body.folder) }))
}
