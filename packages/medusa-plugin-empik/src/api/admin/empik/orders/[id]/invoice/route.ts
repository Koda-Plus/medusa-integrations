import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { sendEmpikInvoiceWorkflow } from "../../../../../../workflows/empik/workflows"
import { bodyOf } from "../../../helpers"

/**
 * POST /admin/empik/orders/:id/invoice { file_name, pdf }
 *
 * Attaches a PDF invoice (base64, up to 8 MB) to the order on Empik, through
 * the documents writer. The file itself is not stored by the plugin.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const body = bodyOf(req)
  if (typeof body.file_name !== "string" || !body.file_name.trim() || typeof body.pdf !== "string" || !body.pdf) {
    res.status(400).json({ code: "invalid", message: "Send { file_name, pdf } with the PDF in base64." })
    return
  }
  const { result } = await sendEmpikInvoiceWorkflow(req.scope).run({ input: { id: req.params.id, file_name: body.file_name, pdf: body.pdf } })
  res.json(result)
}
