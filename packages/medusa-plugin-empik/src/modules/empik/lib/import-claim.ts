/**
 * THE ATOMIC STEPS OF THE ORDER IMPORT, in SQL. Zero runtime imports: the
 * connection is injected, so the tests check the statements without a
 * database.
 *
 * WHY RAW SQL: the generated service updates "by selector" by listing the
 * rows first and updating them by id afterwards, so two processes could
 * both claim one order and create two Medusa orders. A claim is ONE
 * statement; Postgres lets exactly one of two concurrent ones see the old
 * state. Writing the result goes through the claim token, so a process
 * whose lease ran out cannot overwrite the one that took over.
 */

import { ORDER_TABLE } from "./constants"
import { rowsOf, type SqlRunner } from "./run-lease"

const T = `"${ORDER_TABLE}"`

/**
 * Claims one order for import: a new one without a Medusa order, or a
 * failed one whose pause is over. True when this process holds it now.
 */
export async function claimImport(sql: SqlRunner, id: string, args: { token: string; leaseUntil: Date; now: Date; maxAttempts: number }): Promise<boolean> {
  const result = await sql.raw(
    `update ${T}
     set "state" = 'importing', "import_claim" = ?, "import_lease_until" = ?, "attempts" = "attempts" + 1, "updated_at" = now()
     where "id" = ? and "deleted_at" is null
       and (("state" = 'new' and "medusa_order_id" is null)
         or ("state" = 'failed' and "attempts" < ? and ("import_next_at" is null or "import_next_at" <= ?)))
     returning "id"`,
    [args.token, args.leaseUntil, id, args.maxAttempts, args.now],
  )
  return rowsOf(result).length > 0
}

/**
 * The Medusa draft exists: its id is written at once, and NOT under the
 * claim. A lost claim must never leave a Medusa order the row does not
 * know: whoever holds the row next finishes it instead of creating a
 * second one. False only when the row already names another order.
 */
export async function recordDraft(sql: SqlRunner, id: string, medusaOrderId: string): Promise<boolean> {
  const result = await sql.raw(
    `update ${T} set "medusa_order_id" = ?, "updated_at" = now()
     where "id" = ? and "medusa_order_id" is null and "deleted_at" is null
     returning "id"`,
    [medusaOrderId, id],
  )
  return rowsOf(result).length > 0
}

export type ImportEnd = { status: "imported"; importedAt: Date } | { status: "failed"; error: string; nextAt: Date | null } | { status: "held"; error: string }

/** Ends the claim with its result. False when the claim was lost meanwhile. */
export async function finishImport(sql: SqlRunner, id: string, token: string, end: ImportEnd): Promise<boolean> {
  const set =
    end.status === "imported"
      ? { sql: `"state" = 'imported', "last_error" = null, "import_next_at" = null, "imported_at" = ?, "writes_due" = true`, bindings: [end.importedAt] as unknown[] }
      : end.status === "failed"
        ? { sql: `"state" = 'failed', "last_error" = ?, "import_next_at" = ?`, bindings: [end.error.slice(0, 1000), end.nextAt] as unknown[] }
        : { sql: `"state" = 'held', "last_error" = ?, "import_next_at" = null`, bindings: [end.error.slice(0, 1000)] as unknown[] }
  const result = await sql.raw(
    `update ${T} set ${set.sql}, "import_claim" = null, "import_lease_until" = null, "updated_at" = now()
     where "id" = ? and "state" = 'importing' and "import_claim" = ? and "deleted_at" is null
     returning "id"`,
    [...set.bindings, id, token],
  )
  return rowsOf(result).length > 0
}

/**
 * Claims whose process died. With a Medusa order they become `failed` (the
 * next attempt finishes the draft); without one they are HELD: the process
 * may have created an order whose id it never wrote, and a second order
 * would be worse than a person looking once.
 */
export async function releaseStale(sql: SqlRunner, now: Date): Promise<number> {
  const result = await sql.raw(
    `update ${T}
     set "state" = case when "medusa_order_id" is null then 'held' else 'failed' end,
         "last_error" = case when "medusa_order_id" is null
           then 'The import stopped halfway. Check the Medusa orders for this Empik order, then retry or leave it.'
           else 'The import stopped halfway; the next run finishes the Medusa order.' end,
         "import_next_at" = null, "import_claim" = null, "import_lease_until" = null, "updated_at" = now()
     where "state" = 'importing' and "import_lease_until" < ? and "deleted_at" is null
     returning "id"`,
    [now],
  )
  return rowsOf(result).length
}

/**
 * A person sends an order to the import queue with fresh attempts: a held
 * or failed one, or one left out. The note that a person said so keeps a
 * later read from holding it again for the same question.
 */
export async function retryImport(sql: SqlRunner, id: string): Promise<boolean> {
  const result = await sql.raw(
    `update ${T}
     set "state" = case when "medusa_order_id" is null then 'new' else 'failed' end,
         "attempts" = 0, "import_next_at" = null, "last_error" = null, "problems" = null,
         "empik_writes" = coalesce("empik_writes", '{}'::jsonb) || '{"import_confirmed":true}'::jsonb, "updated_at" = now()
     where "id" = ? and "state" in ('held', 'failed', 'ignored') and "deleted_at" is null
     returning "id"`,
    [id],
  )
  return rowsOf(result).length > 0
}

/** A person leaves an order out: never imported. Only while it has no Medusa order. */
export async function ignoreOrder(sql: SqlRunner, id: string): Promise<boolean> {
  const result = await sql.raw(
    `update ${T} set "state" = 'ignored', "last_error" = null, "problems" = null, "updated_at" = now()
     where "id" = ? and "state" in ('new', 'held', 'failed') and "medusa_order_id" is null and "deleted_at" is null
     returning "id"`,
    [id],
  )
  return rowsOf(result).length > 0
}

/**
 * Merges keys into `empik_writes` IN SQL (`||` on jsonb): a run that read
 * the row minutes ago never overwrites what a subscriber added meanwhile
 * (a shipment, a cancellation). Only the keys given change.
 */
export async function mergeWrites(sql: SqlRunner, id: string, patch: Record<string, unknown>, flags: { due?: boolean; cancelHandled?: Date; readAt?: Date | null } = {}): Promise<void> {
  const sets = [`"empik_writes" = coalesce("empik_writes", '{}'::jsonb) || ?::jsonb`]
  const bindings: unknown[] = [JSON.stringify(patch)]
  if (flags.due === true) sets.push(`"writes_due" = true`)
  else if (flags.due === false && flags.readAt) {
    /* Off the queue only when nobody touched the row since it was read: an event meanwhile keeps it due. */
    sets.push(`"writes_due" = case when date_trunc('milliseconds', "updated_at") <= ? then false else "writes_due" end`)
    bindings.push(flags.readAt)
  } else if (flags.due === false) sets.push(`"writes_due" = false`)
  if (flags.cancelHandled) {
    sets.push(`"cancel_handled_at" = ?`)
    bindings.push(flags.cancelHandled)
  }
  await sql.raw(`update ${T} set ${sets.join(", ")}, "updated_at" = now() where "id" = ? and "deleted_at" is null`, [...bindings, id])
}

/**
 * A person resumes the writes of an imported order that waits for them:
 * the note and the error go, the attempts start again.
 */
export async function resumeWrites(sql: SqlRunner, id: string): Promise<boolean> {
  const result = await sql.raw(
    `update ${T}
     set "empik_writes" = (coalesce("empik_writes", '{}'::jsonb) - 'attention' - 'error' - 'error_at') || '{"attempts":0}'::jsonb,
         "writes_due" = true, "updated_at" = now()
     where "id" = ? and "state" = 'imported' and "deleted_at" is null
     returning "id"`,
    [id],
  )
  return rowsOf(result).length > 0
}
