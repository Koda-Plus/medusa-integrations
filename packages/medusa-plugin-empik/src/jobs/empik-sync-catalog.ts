import type { MedusaContainer } from "@medusajs/framework/types"
import { JOB_SCHEDULE } from "../modules/empik/lib/constants"
import { connectionGaps } from "../modules/empik/lib/options"
import { catalogChangedAt, runDue, timeOf } from "../modules/empik/lib/schedule"
import { empikSvc } from "../modules/empik/lib/store"
import { CATALOG_RUN } from "../workflows/empik/sync-catalog"
import { syncEmpikCatalogWorkflow } from "../workflows/empik/workflows"

/**
 * THE EMPIK CATALOG, EVERY `catalog.intervalMinutes` (default 15) AND AFTER
 * CATALOG CHANGES. The job wakes every 5 minutes and runs only when it is
 * due (`lib/schedule.ts`) or when Empik owes the result of a file. Nothing happens until the connection is set up.
 */
export default async function empikSyncCatalogJob(container: MedusaContainer): Promise<void> {
  const svc = empikSvc(container)
  const o = svc.getOptions()
  if (connectionGaps(o).length > 0) return
  const [row] = await svc.listEmpikWriters({ id: CATALOG_RUN }, { take: 1, select: ["id", "last_run_at"] })
  const due = runDue(Date.now(), timeOf(row?.last_run_at), o.catalog.intervalMinutes, catalogChangedAt())
  /* A file Empik still works through: its result is read on every tick. */
  const waits = due.due ? [] : await svc.listEmpikImports({ status: "pending", demo: o.demo }, { take: 1, select: ["id"] })
  if (!due.due && waits.length === 0) return
  await syncEmpikCatalogWorkflow(container).run({ input: { trigger: due.due ? due.trigger : "results" } })
}

export const config = {
  name: "empik-sync-catalog",
  schedule: JOB_SCHEDULE,
}
