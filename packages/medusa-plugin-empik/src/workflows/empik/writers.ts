/**
 * THE WRITER ROWS: both switches read together, a person's toggle written,
 * and the outcomes of one run counted for the circuit breaker.
 */

import { WRITERS, type WriterKey } from "../../modules/empik/lib/constants"
import type { WriterDto } from "../../modules/empik/lib/contract"
import { EmpikApiError } from "../../modules/empik/lib/empik-client"
import type { EmpikServiceLike } from "../../modules/empik/lib/store"
import { afterOutcome, outcomeOfStatus, writerState, type WriteOutcome, type WriterPatch, type WriterMode, type WriterRow, type WriterState } from "../../modules/empik/lib/writers"
import { errorText } from "./runtime"

export const modeOf = (svc: EmpikServiceLike): WriterMode => {
  const o = svc.getOptions()
  return o.demo ? "demo" : o.sandbox ? "sandbox" : "live"
}

const iso = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : typeof v === "string" && v ? new Date(v).toISOString() : null)

export async function writerRows(svc: EmpikServiceLike): Promise<Map<WriterKey, WriterRow>> {
  const rows = (await svc.listEmpikWriters({ id: [...WRITERS] }, { take: null })) as unknown as WriterRow[]
  return new Map(rows.map((r) => [r.id as WriterKey, r]))
}

export function stateOf(svc: EmpikServiceLike, key: WriterKey, row: WriterRow | null): WriterState {
  const o = svc.getOptions()
  return writerState({ key, allowed: o.writes[key], row, mode: modeOf(svc), hasKey: Boolean(o.apiKey), blocked: o.environmentRejected })
}

export async function writerDtos(svc: EmpikServiceLike): Promise<WriterDto[]> {
  const rows = await writerRows(svc)
  return WRITERS.map((key) => {
    const row = rows.get(key) ?? null
    const s = stateOf(svc, key, row)
    return {
      ...s,
      changedBy: row?.changed_by ?? null,
      changedAt: iso(row?.changed_at),
      failureStreak: Number(row?.failure_streak) || 0,
      lastFailure: row?.last_failure ?? null,
      lastFailureAt: iso(row?.last_failure_at),
      trippedAt: iso(row?.tripped_at),
      tripReason: row?.trip_reason ?? null,
      lastSuccessAt: iso(row?.last_success_at),
    }
  })
}

/** Arms or disarms a writer for the current mode (the row is created on first use). */
export async function setWriter(svc: EmpikServiceLike, key: WriterKey, patch: Record<string, unknown>): Promise<void> {
  const [row] = await svc.listEmpikWriters({ id: key }, { take: 1, select: ["id"] })
  if (row) await svc.updateEmpikWriters([{ id: key, ...patch }])
  else {
    try {
      await svc.createEmpikWriters([{ id: key, ...patch }])
    } catch {
      /* Created by another request meanwhile. */
      await svc.updateEmpikWriters([{ id: key, ...patch }])
    }
  }
}

/** The writers that write now (both switches on, nothing blocking). */
export async function effectiveWriters(svc: EmpikServiceLike): Promise<{ rows: Map<WriterKey, WriterRow>; states: Map<WriterKey, WriterState> }> {
  const rows = await writerRows(svc)
  const states = new Map(WRITERS.map((k) => [k, stateOf(svc, k, rows.get(k) ?? null)] as const))
  return { rows, states }
}

/** An Empik error, or anything else, as the outcome of one write. */
export function outcomeOfError(err: unknown): WriteOutcome {
  const message = errorText(err)
  if (err instanceof EmpikApiError) return err.outcomeUnknown ? { kind: "systemic", message } : outcomeOfStatus(err.status, message)
  return { kind: "systemic", message }
}

/**
 * The outcomes of one run for one writer, counted in memory and written
 * once at the end (or at once when the breaker trips, which also stops
 * the writer for the rest of the run).
 */
export class WriterSession {
  private row: Pick<WriterRow, "failure_streak" | "armed">
  private patch: WriterPatch = {}
  private tripped_ = false
  readonly key: WriterKey
  private readonly svc: EmpikServiceLike

  constructor(svc: EmpikServiceLike, key: WriterKey, row: WriterRow | undefined) {
    this.svc = svc
    this.key = key
    this.row = { failure_streak: Number(row?.failure_streak) || 0, armed: Boolean(row?.armed) }
  }

  get tripped(): boolean {
    return this.tripped_
  }

  async record(outcome: WriteOutcome, now: Date = new Date()): Promise<void> {
    if (this.tripped_) return
    const { patch, tripped } = afterOutcome(this.row, outcome, now)
    this.patch = { ...this.patch, ...patch }
    this.row = { failure_streak: patch.failure_streak ?? this.row.failure_streak, armed: patch.armed ?? this.row.armed }
    if (tripped) {
      this.tripped_ = true
      await this.flush()
      this.svc.getLogger().warn(`[empik] The ${this.key} writer was disarmed by the circuit breaker: ${outcome.kind === "ok" ? "" : outcome.message}`)
    }
  }

  async flush(): Promise<void> {
    if (Object.keys(this.patch).length === 0) return
    const patch = this.patch
    this.patch = {}
    await this.svc.updateEmpikWriters([{ id: this.key, ...patch }])
  }
}
