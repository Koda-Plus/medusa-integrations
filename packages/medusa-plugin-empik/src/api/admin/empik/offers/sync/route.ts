import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { syncEmpikCatalogWorkflow } from "../../../../../workflows/empik/workflows"

/**
 * POST /admin/empik/offers/sync
 *
 * Runs the catalog now and answers with the result. Writes only through
 * the writers that are armed; with none it refreshes the rows and the
 * problems, nothing reaches Empik.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const { result } = await syncEmpikCatalogWorkflow(req.scope).run({ input: { trigger: "manual" } })
  res.json(result)
}
