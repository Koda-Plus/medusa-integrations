import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { ReadableStream } from "node:stream/web"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { nameOf } from "../../../modules/bunny/lib/paths"
import { contentType } from "../../../modules/bunny/lib/names"
import { readPrivateLink, type PrivateAction } from "../../../modules/bunny/lib/signing"
import { HttpStorage } from "../../../modules/bunny/lib/storage"
import { bunnyService } from "../../../workflows/bunny/runtime"
import { readBody, respond } from "../../admin/bunny/helpers"

/**
 * /bunny/private?key=&expires=&signature=
 *
 * Private files (order exports, imports) live in a storage zone without a
 * public address. Medusa gives the admin a link to this route instead, signed
 * for one file, one action and 15 minutes (`lib/signing.ts`). No session: the
 * admin's import sends the file with a plain PUT and no cookies.
 */
function open(req: MedusaRequest, res: MedusaResponse, action: PrivateAction): { storage: HttpStorage; key: string } | null {
  const o = bunnyService(req.scope).getOptions()
  const key = o.privateZone ? readPrivateLink(o.privateZone.password, action, req.query as Record<string, unknown>) : null
  if (!o.privateZone || !key) {
    res.status(403).json({ type: "not_allowed", message: "This link is not valid or has expired" })
    return null
  }
  return { storage: new HttpStorage(o.privateZone, o.timeoutMs), key }
}

/** The admin may run on another domain than the backend. */
function allowAdmin(req: MedusaRequest, res: MedusaResponse): void {
  const origin = String(req.headers.origin ?? "")
  const config = req.scope.resolve(ContainerRegistrationKeys.CONFIG_MODULE) as { projectConfig?: { http?: { adminCors?: string } } }
  const allowed = String(config.projectConfig?.http?.adminCors ?? "").split(",").map((s) => s.trim())
  if (!origin || !allowed.includes(origin)) return
  res.setHeader("Access-Control-Allow-Origin", origin)
  res.setHeader("Access-Control-Allow-Methods", "GET, PUT")
  res.setHeader("Access-Control-Allow-Headers", "content-type")
  res.setHeader("Vary", "Origin")
}

export async function OPTIONS(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  allowAdmin(req, res)
  res.status(204).end()
}

export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const place = open(req, res, "get")
  if (!place) return
  let file: Response
  try {
    file = await place.storage.get(place.key)
  } catch (e) {
    await respond(req, res, () => Promise.reject(e))
    return
  }
  res.setHeader("Content-Type", contentType(file.headers.get("content-type")?.split(";")[0]))
  res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(nameOf(place.key))}"`)
  res.setHeader("Cache-Control", "private, no-store")
  res.setHeader("X-Content-Type-Options", "nosniff")
  await pipeline(Readable.fromWeb(file.body as unknown as ReadableStream), res).catch(() => res.destroy())
}

export async function PUT(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  allowAdmin(req, res)
  const place = open(req, res, "put")
  if (!place) return
  await respond(req, res, async () => {
    const content = await readBody(req, bunnyService(req.scope).getOptions().maxUploadBytes)
    await place.storage.put(place.key, content, contentType(String(req.headers["content-type"] ?? "").split(";")[0]))
    return { uploaded: true }
  })
}
