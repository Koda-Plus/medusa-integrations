import type { AuthenticatedMedusaRequest, MedusaRequest } from "@medusajs/framework/http"
import type { IEventBusModuleService } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { CATALOG_CHANGED_EVENT } from "../../../modules/empik/lib/constants"
import { markCatalogChanged } from "../../../modules/empik/lib/schedule"

export function bodyOf(req: MedusaRequest): Record<string, unknown> {
  const b = (req as MedusaRequest & { body?: unknown }).body
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {}
}

/**
 * Something that changes the payloads changed: noted in this process, and
 * sent as an event, so a catalog job in a separate worker hears it too. A
 * lost event only waits for the interval run.
 */
export async function catalogChanged(req: MedusaRequest): Promise<void> {
  markCatalogChanged()
  try {
    const bus = req.scope.resolve<IEventBusModuleService>(Modules.EVENT_BUS)
    await bus.emit({ name: CATALOG_CHANGED_EVENT, data: {} })
  } catch {
    /* No event bus: the interval run picks the change up. */
  }
}

export function intParam(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === "string" ? Number(v) : Number.NaN
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export function strParam(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null
}

/** A LIKE pattern that matches `word` literally. */
export function likeOf(word: string): string {
  return `%${word.replace(/[%_\\]/g, (c) => `\\${c}`)}%`
}

/** The admin user behind the request, for the writer rows (who flipped it). */
export async function actorOf(req: AuthenticatedMedusaRequest): Promise<{ name: string | null; id: string | null }> {
  const id = req.auth_context?.actor_id ?? null
  if (!id) return { name: null, id: null }
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data } = await query.graph({ entity: "user", fields: ["id", "email", "first_name", "last_name"], filters: { id } })
    const u = (data as Array<{ email?: string | null; first_name?: string | null; last_name?: string | null }>)[0]
    const name = [u?.first_name, u?.last_name].filter(Boolean).join(" ").trim() || u?.email || null
    return { name, id }
  } catch {
    return { name: null, id }
  }
}
