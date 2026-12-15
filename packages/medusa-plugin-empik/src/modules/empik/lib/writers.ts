/**
 * THE WRITERS. Pure decisions, zero runtime imports.
 *
 * Every write the plugin makes belongs to one writer (constants.ts,
 * `WRITERS`). Every writer has TWO SWITCHES, both needed:
 *
 *   1. the hard switch, `writes.<writer>` in the plugin options. Off wins and
 *      nothing in the admin can override it;
 *   2. the runtime toggle, an `empik_writer` row a person flips in the admin,
 *      with who and when. A toggle flipped in demo mode does not arm a real
 *      account later (`mode`).
 *
 * The CIRCUIT BREAKER turns the toggle off by itself after
 * WRITER_BREAKER_THRESHOLD systemic failures in a row and says why.
 */

import type { WriterKey } from "./constants"

export const WRITER_BREAKER_THRESHOLD = 5
export const BREAKER_ACTOR = "circuit breaker"

/** `empik_writer` row as the generated service returns it (`id` is the writer key). */
export interface WriterRow {
  id: string
  armed: boolean
  mode: string | null
  changed_by: string | null
  changed_by_id: string | null
  changed_at: Date | string | null
  failure_streak: number
  last_failure: string | null
  last_failure_at: Date | string | null
  tripped_at: Date | string | null
  trip_reason: string | null
  last_success_at: Date | string | null
  last_run_at?: Date | string | null
}

export type WriterBlocker =
  /** `writes.<writer>` is not true in the plugin options. */
  | "hard_switch"
  /** Live mode without the API key. */
  | "missing_key"
  /** The environment option was rejected: nothing may reach Empik. */
  | "blocked"

export interface WriterState {
  key: WriterKey
  allowed: boolean
  requested: boolean
  effective: boolean
  blockers: WriterBlocker[]
  modeChanged: boolean
}

/**
 * Where a writer writes: the simulated Empik, staging (`sandbox`) or production. A
 * writer armed for one never writes to another: moving `environment` from
 * staging to production disarms it like leaving demo does.
 */
export type WriterMode = "demo" | "sandbox" | "live"

export function writerState(args: {
  key: WriterKey
  allowed: boolean
  row: Pick<WriterRow, "armed" | "mode"> | null
  mode: WriterMode
  hasKey: boolean
  blocked: boolean
}): WriterState {
  const blockers: WriterBlocker[] = []
  if (!args.allowed) blockers.push("hard_switch")
  if (args.mode !== "demo" && args.blocked) blockers.push("blocked")
  if (args.mode !== "demo" && !args.hasKey) blockers.push("missing_key")
  const armed = Boolean(args.row?.armed)
  const requested = armed && args.row?.mode === args.mode
  return { key: args.key, allowed: args.allowed, requested, effective: requested && blockers.length === 0, blockers, modeChanged: armed && args.row?.mode !== args.mode }
}

/** Why a person cannot arm the writer now, or null. Disarming is always allowed. */
export function armRefusal(state: WriterState): string | null {
  if (state.blockers.includes("hard_switch")) return `The ${state.key} writer is off in the plugin options (writes.${state.key} is not true). Only the configuration can allow it.`
  if (state.blockers.includes("blocked")) return "The environment option is neither production nor staging: fix it first."
  if (state.blockers.includes("missing_key")) return "Set the Empik API key (apiKey) first."
  return null
}

/**
 * What one write ended with:
 *   ok        accepted
 *   item      failed for reasons of that one offer or order (a field Empik refuses): counted there, the writer runs on
 *   systemic  would fail the next one too (network, 5xx, 429, 401, 403, an answer we do not understand)
 */
export type WriteOutcome = { kind: "ok" } | { kind: "item"; message: string } | { kind: "systemic"; message: string }

export type WriterPatch = Partial<Pick<WriterRow, "armed" | "changed_by" | "changed_by_id" | "changed_at" | "failure_streak" | "last_failure" | "last_failure_at" | "tripped_at" | "trip_reason" | "last_success_at">>

export function afterOutcome(row: Pick<WriterRow, "failure_streak" | "armed">, outcome: WriteOutcome, now: Date, threshold = WRITER_BREAKER_THRESHOLD): { patch: WriterPatch; tripped: boolean } {
  if (outcome.kind === "ok") return { patch: { failure_streak: 0, last_success_at: now }, tripped: false }
  const message = outcome.message.slice(0, 500)
  if (outcome.kind === "item") return { patch: { last_failure: message, last_failure_at: now }, tripped: false }
  const streak = (Number(row.failure_streak) || 0) + 1
  if (streak >= Math.max(1, threshold) && row.armed) {
    return {
      patch: {
        armed: false,
        failure_streak: streak,
        last_failure: message,
        last_failure_at: now,
        tripped_at: now,
        trip_reason: `Disarmed by the circuit breaker after ${streak} failures in a row. Last error: ${message}`.slice(0, 1000),
        changed_by: BREAKER_ACTOR,
        changed_by_id: null,
        changed_at: now,
      },
      tripped: true,
    }
  }
  return { patch: { failure_streak: streak, last_failure: message, last_failure_at: now }, tripped: false }
}

/** An Empik error as an outcome: 4xx other than 401, 403, 408 and 429 belong to the item, the rest to the writer. */
export function outcomeOfStatus(status: number | null, message: string): WriteOutcome {
  if (status !== null && status >= 400 && status < 500 && ![401, 403, 408, 429].includes(status)) return { kind: "item", message }
  return { kind: "systemic", message }
}

/** What arming or disarming writes on the row. */
export function togglePatch(armed: boolean, mode: WriterMode, actor: { name: string | null; id: string | null }, now: Date): Record<string, unknown> {
  return {
    armed,
    mode,
    changed_by: actor.name ?? actor.id ?? "admin",
    changed_by_id: actor.id,
    changed_at: now,
    ...(armed ? { failure_streak: 0, tripped_at: null, trip_reason: null } : {}),
  }
}
