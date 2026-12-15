/**
 * Options of `@koda-plus/medusa-plugin-empik`, passed in `medusa-config.ts`:
 *
 *   plugins: [{ resolve: "@koda-plus/medusa-plugin-empik", options: { ... } }]
 *
 * Every key is optional and nothing here can stop Medusa from starting: a
 * broken value falls back to its default, a missing one leaves its part of
 * the plugin waiting, and the admin says what is missing. Demo mode is only
 * ever on with `demo: true`, never because a key is missing.
 */

import { EMPIK_HOSTS, STATE_NEW, WRITERS, isEnvironment, type Environment, type WriterKey } from "./constants"

export interface EmpikCatalogOptions {
  /** The Medusa region the prices come from (reg_...). Default: the first region in PLN. */
  regionId?: string
  /** The sales channel whose variants go to Empik (sc_...). Default: the default sales channel of the store. */
  salesChannelId?: string
  /** Days until a paid order ships (`leadtime_to_ship`) on offers the plugin creates. Default: the shop's own setting on Empik. */
  leadTimeDays?: number | string
  /** The Empik logistic class code on offers the plugin creates. Default: the one Empik gives. */
  logisticClass?: string
  /** The Empik offer state code. Default "11", a new item. */
  stateCode?: string
  /** Units held back from Empik on every variant. Default 0. */
  stockBuffer?: number | string
  /** Custom offer fields by code, the same on every offer the plugin creates (for example `gpsr-entity-name`). */
  additionalFields?: Record<string, string>
  /** Minutes between catalog syncs. Default 15, from 5 to 1440. */
  intervalMinutes?: number | string
}

export interface EmpikOrdersOptions {
  /** Minutes between reads of Empik orders. Default 5, from 5 to 60. */
  intervalMinutes?: number | string
  /** The Medusa shipping option (so_...) imported orders get. Default: none, the method is named after the Empik delivery. */
  shippingOptionId?: string
  /**
   * The Empik carrier code per Medusa fulfillment provider id, when the
   * provider name does not say it: `{ "manual_manual": "dpd" }`.
   */
  carrierMap?: Record<string, string>
}

export interface EmpikPluginOptions {
  /** Demo mode: a simulated Empik, rows flagged demo. Default: false. */
  demo?: boolean | string
  /** The API key from the Empik seller panel (user menu, "Klucz API"). Never in the repository: `process.env.EMPIK_API_KEY`. */
  apiKey?: string
  /** `production` (default) or `staging`. Each environment has its own key. */
  environment?: Environment | string
  /** The shop id, only when the key's user has access to several shops. */
  shopId?: number | string
  /** How long one Empik call may take, in milliseconds. Default 30000. */
  timeoutMs?: number | string
  catalog?: EmpikCatalogOptions
  orders?: EmpikOrdersOptions
  /**
   * The hard switch of every writer. A writer whose switch is not true
   * never writes, whatever a person does in the admin. Default: all off in
   * live mode, all on in demo mode (nothing real is written there).
   */
  writes?: Partial<Record<WriterKey, boolean | string>>
}

export interface ResolvedEmpikOptions {
  demo: boolean
  apiKey: string | null
  environment: Environment
  /** An environment was given but is not a known one: no client is built (never production instead). */
  environmentRejected: boolean
  baseUrl: string
  /** Not production. */
  sandbox: boolean
  shopId: string | null
  timeoutMs: number
  catalog: {
    regionId: string | null
    salesChannelId: string | null
    leadTimeDays: number | null
    logisticClass: string | null
    stateCode: string
    stockBuffer: number
    additionalFields: Record<string, string>
    intervalMinutes: number
  }
  orders: { intervalMinutes: number; shippingOptionId: string | null; carrierMap: Record<string, string> }
  writes: Record<WriterKey, boolean>
}

function bool(value: unknown): boolean {
  return value === true || value === "true"
}

function str(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return typeof value === "string" && value.trim() ? value.trim() : null
}

function num(value: unknown): number {
  if (typeof value === "number") return value
  if (typeof value === "string" && value.trim()) return Number(value.trim())
  return Number.NaN
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = num(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback
}

function obj<T extends object>(value: unknown): Partial<T> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Partial<T>) : {}
}

function strMap(value: unknown): Record<string, string> {
  return Object.fromEntries(
    Object.entries(obj<Record<string, unknown>>(value))
      .map(([k, v]) => [k.trim(), str(v)] as const)
      .filter((e): e is readonly [string, string] => e[0] !== "" && e[1] !== null),
  )
}

export function resolveOptions(o: EmpikPluginOptions | undefined | null): ResolvedEmpikOptions {
  const opts = obj<EmpikPluginOptions>(o)
  const catalog = obj<EmpikCatalogOptions>(opts.catalog)
  const orders = obj<EmpikOrdersOptions>(opts.orders)
  const writes = obj<Record<WriterKey, boolean | string>>(opts.writes)
  const demo = bool(opts.demo)
  const given = str(opts.environment)
  const environment: Environment = isEnvironment(given) ? given : "production"
  const lead = num(catalog.leadTimeDays)

  return {
    demo,
    apiKey: str(opts.apiKey),
    environment,
    environmentRejected: given !== null && !isEnvironment(given),
    baseUrl: EMPIK_HOSTS[environment],
    sandbox: environment !== "production",
    shopId: str(opts.shopId),
    timeoutMs: clampInt(opts.timeoutMs, 30_000, 1000, 120_000),
    catalog: {
      regionId: str(catalog.regionId),
      salesChannelId: str(catalog.salesChannelId),
      leadTimeDays: Number.isInteger(lead) && lead >= 0 && lead <= 365 ? lead : null,
      logisticClass: str(catalog.logisticClass),
      stateCode: str(catalog.stateCode) ?? STATE_NEW,
      stockBuffer: clampInt(catalog.stockBuffer, 0, 0, 1_000_000),
      additionalFields: strMap(catalog.additionalFields),
      intervalMinutes: clampInt(catalog.intervalMinutes, 15, 5, 1440),
    },
    orders: {
      intervalMinutes: clampInt(orders.intervalMinutes, 5, 5, 60),
      shippingOptionId: str(orders.shippingOptionId),
      carrierMap: strMap(orders.carrierMap),
    },
    writes: Object.fromEntries(WRITERS.map((k) => [k, writes[k] === undefined ? demo : bool(writes[k])])) as Record<WriterKey, boolean>,
  }
}

/**
 * What the connection still needs, in the order the setup guide asks for
 * it. An empty list: the plugin can talk to Empik (or simulates it in demo).
 */
export type ConnectionGap = "api_key" | "environment_rejected"

export function connectionGaps(o: ResolvedEmpikOptions): ConnectionGap[] {
  if (o.demo) return []
  const gaps: ConnectionGap[] = []
  if (o.environmentRejected) gaps.push("environment_rejected")
  if (!o.apiKey) gaps.push("api_key")
  return gaps
}
