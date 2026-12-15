import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { syncEmpikOrdersWorkflow } from "../../../../../workflows/empik/workflows"

/**
 * POST /admin/empik/orders/sync
 *
 * Reads the Empik orders now, accepts, imports and writes back through the
 * writers that are armed, and answers with the result.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const { result } = await syncEmpikOrdersWorkflow(req.scope).run({ input: { trigger: "manual" } })
  res.json(result)
}
