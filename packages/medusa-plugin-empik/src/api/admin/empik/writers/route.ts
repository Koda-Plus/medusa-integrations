import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { isWriterKey } from "../../../../modules/empik/lib/constants"
import type { WritersResponse } from "../../../../modules/empik/lib/contract"
import { empikSvc } from "../../../../modules/empik/lib/store"
import { armRefusal, togglePatch } from "../../../../modules/empik/lib/writers"
import { modeOf, setWriter, stateOf, writerDtos, writerRows } from "../../../../workflows/empik/writers"
import { actorOf, bodyOf, catalogChanged } from "../helpers"

/**
 * GET  /admin/empik/writers                  the writers with both switches
 * POST /admin/empik/writers { key, armed }   a person arms or disarms one
 *
 * Arming is refused (409, with the reason) while the hard switch is off or
 * something blocks the writer; disarming always works. The row remembers
 * who flipped it, when, and in which mode.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse): Promise<void> {
  const body: WritersResponse = { writers: await writerDtos(empikSvc(req.scope)) }
  res.json(body)
}

export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse): Promise<void> {
  const svc = empikSvc(req.scope)
  const body = bodyOf(req)
  const key = body.key
  if (!isWriterKey(key) || typeof body.armed !== "boolean") {
    res.status(400).json({ code: "invalid", message: "Send { key: offers | stock | acceptance | orders | orderStatus | documents, armed: true | false }." })
    return
  }
  if (body.armed) {
    const refusal = armRefusal(stateOf(svc, key, (await writerRows(svc)).get(key) ?? null))
    if (refusal) {
      res.status(409).json({ code: "refused", message: refusal })
      return
    }
  }
  const actor = await actorOf(req)
  await setWriter(svc, key, togglePatch(body.armed, modeOf(svc), actor, new Date()))
  svc.getLogger().info(`[empik] The ${key} writer was ${body.armed ? "armed" : "disarmed"} by ${actor.name ?? actor.id ?? "an admin"}.`)
  /* An armed catalog writer should not wait for the interval. */
  if (body.armed && (key === "offers" || key === "stock")) await catalogChanged(req)
  const out: WritersResponse = { writers: await writerDtos(svc) }
  res.json(out)
}
