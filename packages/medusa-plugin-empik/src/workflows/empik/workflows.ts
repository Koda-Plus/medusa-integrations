import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { MedusaError } from "@medusajs/framework/utils"
import type { CatalogRunResult, OrderRunResult } from "../../modules/empik/lib/contract"
import { ignoreOrder, resumeWrites, retryImport } from "../../modules/empik/lib/import-claim"
import { empikSvc } from "../../modules/empik/lib/store"
import { forceAccept, runEmpikOrders, sendInvoice } from "./orders"
import { sqlOf } from "./runtime"
import { runEmpikCatalogSync } from "./sync-catalog"

/**
 * The catalog run as a workflow, for the job, the admin and your own code:
 *
 *   await syncEmpikCatalogWorkflow(container).run({ input: { trigger: "manual" } })
 *
 * A single step: what reached Empik cannot be taken back by a compensation,
 * and every row records what was sent, so the next run continues from there.
 */
export const syncEmpikCatalogStep = createStep("empik-sync-catalog-step", async (input: { trigger?: string }, { container }) => {
  const result: CatalogRunResult = await runEmpikCatalogSync(container, input)
  return new StepResponse(result)
})

export const syncEmpikCatalogWorkflow = createWorkflow("empik-sync-catalog", (input: { trigger?: string }) => {
  return new WorkflowResponse(syncEmpikCatalogStep(input))
})

/**
 * Empik orders: read, accepted (acceptance writer), imported into Medusa
 * (orders writer), the parcel sent back (orderStatus writer), returns read:
 *
 *   await syncEmpikOrdersWorkflow(container).run({ input: { trigger: "manual" } })
 *
 * One step: every order is claimed and finished on its own, and a Medusa
 * order created for one Empik order is never undone because another failed.
 */
export const syncEmpikOrdersStep = createStep("empik-sync-orders-step", async (input: { trigger?: string }, { container }) => {
  const result: OrderRunResult = await runEmpikOrders(container, input)
  return new StepResponse(result)
})

export const syncEmpikOrdersWorkflow = createWorkflow("empik-sync-orders", (input: { trigger?: string }) => {
  return new WorkflowResponse(syncEmpikOrdersStep(input))
})

/**
 * What a person decides about one Empik order (`id` is the plugin's row):
 *
 *   retry   import it, with fresh attempts, whatever the plugin asked
 *   ignore  leave it out; its units are offered again
 *   accept  accept it on Empik although the stock or a SKU does not add up
 *   resume  send the waiting parcel number or cancellation again
 */
export const ORDER_ACTIONS = ["retry", "ignore", "accept", "resume"] as const
export type OrderAction = (typeof ORDER_ACTIONS)[number]

const REFUSALS: Record<Exclude<OrderAction, "accept">, string> = {
  retry: "Only a held, failed or ignored order can be imported again.",
  ignore: "Only an order without a Medusa order can be left out.",
  resume: "Only an imported order has writes to resume.",
}

export const decideEmpikOrderStep = createStep("empik-decide-order-step", async (input: { id: string; action: OrderAction }, { container }) => {
  if (input.action === "accept") await forceAccept(container, input.id)
  else {
    const sql = sqlOf(container)
    const ok = await (input.action === "retry" ? retryImport(sql, input.id) : input.action === "ignore" ? ignoreOrder(sql, input.id) : resumeWrites(sql, input.id))
    if (!ok) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, REFUSALS[input.action])
  }
  empikSvc(container).getLogger().info(`[empik] Order row ${input.id}: ${input.action} by an admin.`)
  return new StepResponse({ ok: true })
})

export const decideEmpikOrderWorkflow = createWorkflow("empik-decide-order", (input: { id: string; action: OrderAction }) => {
  return new WorkflowResponse(decideEmpikOrderStep(input))
})

/**
 * An invoice attached to an imported order on Empik, for your invoicing
 * code (`pdf` is base64):
 *
 *   await sendEmpikInvoiceWorkflow(container).run({ input: { medusa_order_id, file_name: "FV-1-2026.pdf", pdf } })
 */
export type EmpikInvoiceInput = { id?: string; medusa_order_id?: string; file_name: string; pdf: string }

export const sendEmpikInvoiceStep = createStep("empik-send-invoice-step", async (input: EmpikInvoiceInput, { container }) => {
  const sent = await sendInvoice(container, { rowId: input.id, medusaOrderId: input.medusa_order_id, fileName: input.file_name, pdf: new Uint8Array(Buffer.from(input.pdf, "base64")) })
  return new StepResponse(sent)
})

export const sendEmpikInvoiceWorkflow = createWorkflow("empik-send-invoice", (input: EmpikInvoiceInput) => {
  return new WorkflowResponse(sendEmpikInvoiceStep(input))
})
