import type { MedusaContainer } from "@medusajs/framework/types"
import { JOB_SCHEDULE } from "../modules/empik/lib/constants"
import { connectionGaps } from "../modules/empik/lib/options"
import { runDue, timeOf } from "../modules/empik/lib/schedule"
import { empikSvc } from "../modules/empik/lib/store"
import { ORDERS_RUN } from "../workflows/empik/orders"
import { syncEmpikOrdersWorkflow } from "../workflows/empik/workflows"

/**
 * EMPIK ORDERS, EVERY `orders.intervalMinutes` (default 5). The job wakes
 * every 5 minutes, as often as Empik advises (it has no webhooks for
 * sellers); a shorter interval changes nothing. Nothing happens until the connection is
 * set up.
 */
export default async function empikSyncOrdersJob(container: MedusaContainer): Promise<void> {
  const svc = empikSvc(container)
  const o = svc.getOptions()
  if (connectionGaps(o).length > 0) return
  const [row] = await svc.listEmpikWriters({ id: ORDERS_RUN }, { take: 1, select: ["id", "last_run_at"] })
  const due = runDue(Date.now(), timeOf(row?.last_run_at), o.orders.intervalMinutes, null)
  if (!due.due) return
  await syncEmpikOrdersWorkflow(container).run({ input: { trigger: due.trigger } })
}

export const config = {
  name: "empik-sync-orders",
  schedule: JOB_SCHEDULE,
}
