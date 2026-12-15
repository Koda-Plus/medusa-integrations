/**
 * WHEN A JOB RUNS. Pure, zero runtime imports.
 *
 * Every job wakes every 5 minutes. The catalog runs when it never ran,
 * when the interval has passed since the last run, or when the catalog
 * changed after the last run and that run is at least 5 minutes old (the
 * debounce: a batch of product edits gives one run, not twenty).
 */

const MINUTE = 60_000
/** A run due within the next tick runs now. */
const SLACK = MINUTE
export const CHANGE_DEBOUNCE_MS = 5 * MINUTE

export type RunDue = { due: false } | { due: true; trigger: "first" | "schedule" | "change" }

export function runDue(now: number, lastAt: number | null, intervalMinutes: number, changedAt: number | null): RunDue {
  if (lastAt === null) return { due: true, trigger: "first" }
  const age = now - lastAt
  if (age >= intervalMinutes * MINUTE - SLACK) return { due: true, trigger: "schedule" }
  if (changedAt !== null && changedAt > lastAt && age >= CHANGE_DEBOUNCE_MS - SLACK) return { due: true, trigger: "change" }
  return { due: false }
}

type ChangeHolder = typeof globalThis & { [k: symbol]: number | undefined }
const CHANGED = Symbol.for("koda.empik.catalog.changedAt")

/** The catalog changed (a product or variant event). In memory: a restart runs on the interval anyway. */
export function markCatalogChanged(at: number = Date.now()): void {
  ;(globalThis as ChangeHolder)[CHANGED] = at
}

export function catalogChangedAt(): number | null {
  return (globalThis as ChangeHolder)[CHANGED] ?? null
}

export function timeOf(v: unknown): number | null {
  const t = v instanceof Date ? v.getTime() : typeof v === "string" ? Date.parse(v) : Number.NaN
  return Number.isFinite(t) ? t : null
}
