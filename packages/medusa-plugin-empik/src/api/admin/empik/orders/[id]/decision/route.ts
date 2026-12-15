import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ORDER_ACTIONS, decideEmpikOrderWorkflow, type OrderAction } from "../../../../../../workflows/empik/workflows"
import { bodyOf } from "../../../helpers"

/**
 * POST /admin/empik/orders/:id/decision { action: retry | ignore | accept | resume }
 *
 * What a person decides about one Empik order (`:id` is the plugin's row).
 * The next order run carries it out.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const action = bodyOf(req).action
  if (!(ORDER_ACTIONS as readonly unknown[]).includes(action)) {
    res.status(400).json({ code: "invalid", message: `Send { action: ${ORDER_ACTIONS.join(" | ")} }.` })
    return
  }
  const { result } = await decideEmpikOrderWorkflow(req.scope).run({ input: { id: req.params.id, action: action as OrderAction } })
  res.json(result)
}
