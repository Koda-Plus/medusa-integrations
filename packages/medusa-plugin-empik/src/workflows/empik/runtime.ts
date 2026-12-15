/**
 * WHAT EVERY EMPIK RUN NEEDS FROM MEDUSA: Query, the tax module, the
 * database connection, one run at a time per process and one across
 * processes.
 */

import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { ensureLeaseRow, withRunLease, type SqlRunner } from "../../modules/empik/lib/run-lease"
import type { TaxLinesLike } from "./catalog"

export type Scope = Pick<MedusaContainer, "resolve">

export interface QueryLike {
  graph(args: Record<string, unknown>): Promise<{ data: unknown[] }>
}

export function queryOf(scope: Scope): QueryLike {
  return scope.resolve(ContainerRegistrationKeys.QUERY) as unknown as QueryLike
}

export function sqlOf(scope: Scope): SqlRunner {
  return scope.resolve(ContainerRegistrationKeys.PG_CONNECTION) as unknown as SqlRunner
}

/** The tax module, for gross prices from net ones; null when the app runs without it. */
export function taxesOf(scope: Scope): TaxLinesLike | null {
  try {
    const svc = scope.resolve(Modules.TAX) as unknown as Partial<TaxLinesLike> | undefined
    return svc && typeof svc.getTaxLines === "function" ? (svc as TaxLinesLike) : null
  } catch {
    return null
  }
}

type LockHolder = typeof globalThis & { [k: symbol]: boolean | undefined }

function lockSymbol(name: string): symbol {
  return Symbol.for(`koda.empik.lock.${name}`)
}

export function isLocked(name: string): boolean {
  return Boolean((globalThis as LockHolder)[lockSymbol(name)])
}

/** Runs `fn` unless a run of the same name is in progress in this process; then null. */
export async function withLock<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
  const holder = globalThis as LockHolder
  const key = lockSymbol(name)
  if (holder[key]) return null
  holder[key] = true
  try {
    return await fn()
  } finally {
    holder[key] = false
  }
}

/** Longer than any run; a crashed process frees the lease after it. */
export const RUN_LEASE_MS = 20 * 60_000

/**
 * Runs `fn` as the only run of `name`: first in this process, then across
 * processes through the database lease. Null when another run holds
 * either, so `fn` must never return null itself.
 */
export async function withRun<T extends {}>(scope: Scope, name: string, fn: () => Promise<T>): Promise<T | null> {
  const out = await withLock(name, async () => {
    const sql = sqlOf(scope)
    await ensureLeaseRow(sql, name)
    return withRunLease(sql, name, RUN_LEASE_MS, fn)
  })
  return out ?? null
}

export function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += Math.max(1, size)) out.push(list.slice(i, i + Math.max(1, size)))
  return out
}

/** The message of anything thrown. A failed core workflow throws a plain object with a message, not an Error. */
export function errorText(err: unknown): string {
  const message = err && typeof err === "object" ? (err as { message?: unknown }).message : err
  return (typeof message === "string" && message ? message : err instanceof Error ? err.name : typeof err === "object" ? JSON.stringify(err) : String(err)).slice(0, 500)
}
