/**
 * Order rows as the admin sees them. Pure.
 */
import { isOrderState } from "./constants"
import type { OrderDto } from "./contract"
import { iso } from "./offers"
import type { EmpikWrites, StoredLine, StoredReturn } from "./order-input"

export function toOrderDto(r: Record<string, unknown> & { id: string }): OrderDto {
  const total = r.total as { amount?: unknown; currency_code?: unknown } | null
  return {
    id: r.id,
    empikOrderId: String(r.empik_order_id ?? ""),
    state: isOrderState(r.state) ? r.state : "new",
    empikState: typeof r.empik_state === "string" ? r.empik_state : null,
    total: total && typeof total.amount === "number" ? { amount: total.amount, currency_code: String(total.currency_code ?? "pln") } : null,
    items: Number(r.items) || 0,
    lines: Array.isArray(r.lines) ? (r.lines as StoredLine[]) : [],
    delivery: (r.delivery as OrderDto["delivery"]) ?? null,
    medusaOrderId: typeof r.medusa_order_id === "string" ? r.medusa_order_id : null,
    problems: Array.isArray(r.problems) ? r.problems.map(String) : [],
    lastError: typeof r.last_error === "string" ? r.last_error : null,
    attempts: Number(r.attempts) || 0,
    writes: (r.empik_writes as EmpikWrites | null) ?? null,
    returns: Array.isArray(r.returns) ? (r.returns as StoredReturn[]) : [],
    orderedAt: iso(r.ordered_at),
    shipBy: iso(r.ship_by),
    importedAt: iso(r.imported_at),
    demo: r.demo === true,
  }
}
