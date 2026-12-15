/**
 * RUN LEASES IN SQL. Zero runtime imports: the connection is injected
 * (`SqlRunner`, the Knex instance Medusa registers as `__pg_connection__`),
 * so the tests check the statements without a database.
 *
 * A lease is ONE statement on the writer's row: Postgres lets exactly one
 * of two concurrent processes (a worker and a server, two servers) take
 * it. The in-process lock stays in front of it; this is what holds between
 * processes. A crashed process frees the lease when it runs out.
 */

import { WRITER_TABLE } from "./constants"

export interface SqlRunner {
  raw(sql: string, bindings?: readonly unknown[]): Promise<unknown>
}

export function rowsOf<T = Record<string, unknown>>(result: unknown): T[] {
  const rows = (result as { rows?: unknown } | null)?.rows
  return Array.isArray(rows) ? (rows as T[]) : []
}

const W = `"${WRITER_TABLE}"`

export async function takeRunLease(sql: SqlRunner, id: string, token: string, until: Date, now: Date): Promise<boolean> {
  const result = await sql.raw(
    `update ${W} set "lease_token" = ?, "lease_until" = ?, "updated_at" = now()
     where "id" = ? and "deleted_at" is null and ("lease_until" is null or "lease_until" < ?)
     returning "id"`,
    [token, until, id, now],
  )
  return rowsOf(result).length > 0
}

/** Frees the lease and notes when the run ended (the job schedule reads `last_run_at`). */
export async function releaseRunLease(sql: SqlRunner, id: string, token: string, ranAt: Date | null): Promise<void> {
  if (ranAt) await sql.raw(`update ${W} set "lease_token" = null, "lease_until" = null, "last_run_at" = ?, "updated_at" = now() where "id" = ? and "lease_token" = ?`, [ranAt, id, token])
  else await sql.raw(`update ${W} set "lease_token" = null, "lease_until" = null, "updated_at" = now() where "id" = ? and "lease_token" = ?`, [id, token])
}

/** The row of a lease (a writer or the catalog run), created once, never armed by this. */
export async function ensureLeaseRow(sql: SqlRunner, id: string): Promise<void> {
  await sql.raw(`insert into ${W} ("id") values (?) on conflict ("id") do nothing`, [id])
}

/*
 * A cursor row per account (`orders-run@production`): a look at staging in
 * between does not lose where production was.
 */
const cursorId = (id: string, account: string) => `${id}@${account}`

/** Where the next read of this account starts (an ISO date); null before its first read. */
export async function readCursor(sql: SqlRunner, id: string, account: string): Promise<string | null> {
  return rowsOf<{ cursor: string | null }>(await sql.raw(`select "cursor" from ${W} where "id" = ?`, [cursorId(id, account)]))[0]?.cursor ?? null
}

export async function writeCursor(sql: SqlRunner, id: string, account: string, at: string): Promise<void> {
  await sql.raw(`insert into ${W} ("id", "cursor") values (?, ?) on conflict ("id") do update set "cursor" = excluded."cursor", "updated_at" = now()`, [cursorId(id, account), at])
}

/** Runs `fn` under the database lease `id`; null when another process holds it. */
export async function withRunLease<T>(sql: SqlRunner, id: string, ms: number, fn: () => Promise<T>, now: () => Date = () => new Date()): Promise<T | null> {
  const token = `${id}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2)}`
  const start = now()
  if (!(await takeRunLease(sql, id, token, new Date(start.getTime() + ms), start))) return null
  let ranAt: Date | null = null
  try {
    const out = await fn()
    ranAt = now()
    return out
  } finally {
    await releaseRunLease(sql, id, token, ranAt).catch(() => undefined)
  }
}
