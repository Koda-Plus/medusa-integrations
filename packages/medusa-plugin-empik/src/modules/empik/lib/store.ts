import { ACCEPTANCE_STATE, IMPORT_MAX_ATTEMPTS } from "./order-input"
import type { MedusaContainer } from "@medusajs/framework/types"
import { EMPIK_MODULE, OFFER_STATES, ORDER_STATES, type OfferState, type OrderState, type WriterKey } from "./constants"
import type { ApiMode, ConnectionResponse, OfferCounts, OrderCounts, StatusResponse, WriterDto } from "./contract"
import { DEMO_BASE_URL, demoFetch } from "./demo-empik"
import { EmpikApiError, EmpikClient } from "./empik-client"
import { KIT_META } from "./kit-meta"
import { SHOP_REASONS } from "./offer-sync"
import { connectionGaps, type ResolvedEmpikOptions } from "./options"
import { parseCodes, parseShop } from "./shop"

export type Row = Record<string, unknown> & {
  id: string
  created_at?: string | Date | null
  updated_at?: string | Date | null
}

type Filters = Record<string, unknown>

/**
 * The generated CRUD of the module, as routes, jobs and workflows use it
 * from outside the service (through the container). Kept structural so the
 * code never imports the concrete service class and the service stays thin.
 */
export interface EmpikServiceLike {
  getOptions(): ResolvedEmpikOptions
  isDemo(): boolean
  getLogger(): { warn(msg: string): void; info(msg: string): void; error(msg: string): void }

  listEmpikOffers(filters?: Filters, config?: Filters): Promise<Row[]>
  listAndCountEmpikOffers(filters?: Filters, config?: Filters): Promise<[Row[], number]>
  createEmpikOffers(data: unknown | unknown[]): Promise<Row[]>
  updateEmpikOffers(data: unknown | unknown[]): Promise<Row[]>

  listEmpikImports(filters?: Filters, config?: Filters): Promise<Row[]>
  createEmpikImports(data: unknown | unknown[]): Promise<Row[]>
  updateEmpikImports(data: unknown | unknown[]): Promise<Row[]>

  listEmpikOrders(filters?: Filters, config?: Filters): Promise<Row[]>
  listAndCountEmpikOrders(filters?: Filters, config?: Filters): Promise<[Row[], number]>
  createEmpikOrders(data: unknown | unknown[]): Promise<Row[]>
  updateEmpikOrders(data: unknown | unknown[]): Promise<Row[]>

  listEmpikWriters(filters?: Filters, config?: Filters): Promise<Row[]>
  createEmpikWriters(data: unknown | unknown[]): Promise<Row[]>
  updateEmpikWriters(data: unknown | unknown[]): Promise<Row[]>
}

export function empikSvc(scope: Pick<MedusaContainer, "resolve">): EmpikServiceLike {
  return scope.resolve(EMPIK_MODULE) as EmpikServiceLike
}

export function apiMode(o: ResolvedEmpikOptions): ApiMode {
  if (o.demo) return "demo"
  if (o.environmentRejected) return "blocked"
  if (!o.apiKey) return "missing_key"
  return o.sandbox ? "sandbox" : "live"
}

export function apiHost(o: ResolvedEmpikOptions): string {
  return new URL(o.demo ? DEMO_BASE_URL : o.baseUrl).host
}

export const USER_AGENT = `KodaPlus-Medusa-Empik/${KIT_META.version} (+https://koda.plus)`

/**
 * The Empik client for these options: the simulated API in demo mode, the
 * real one with a key, null without a key (nothing may reach Empik then).
 */
export function empikClient(o: ResolvedEmpikOptions, writers: readonly WriterKey[] = [], logger?: { warn(msg: string): void }): EmpikClient | null {
  const common = { timeoutMs: o.timeoutMs, userAgent: USER_AGENT, writers, logger }
  if (o.demo) return new EmpikClient({ ...common, apiKey: "demo-key", baseUrl: DEMO_BASE_URL, fetch: demoFetch(), sleep: async () => undefined })
  /* A rejected environment never falls back to production: a staging key must not write to the real shop. */
  if (!o.apiKey || o.environmentRejected) return null
  return new EmpikClient({ ...common, apiKey: o.apiKey, baseUrl: o.baseUrl, shopId: o.shopId })
}

/** The Empik account the rows describe. */
export function accountOf(o: Pick<ResolvedEmpikOptions, "demo" | "environment" | "shopId">): string {
  return o.demo ? "demo" : `${o.environment}${o.shopId ? `/${o.shopId}` : ""}`
}

/**
 * The order rows of the account in use. Rows of another one (staging before
 * production) stay as they are and count nowhere. A `shopId` set later
 * still finds the rows read without it.
 */
export function orderScope(o: Pick<ResolvedEmpikOptions, "demo" | "environment" | "shopId">): Record<string, unknown> {
  if (o.demo) return { demo: true, account: "demo" }
  return { demo: false, account: o.shopId ? [accountOf(o), o.environment] : { $like: `${o.environment}%` } }
}

export interface StatusExtra {
  offers: OfferCounts
  orders: OrderCounts
  noCard: number
  returns: number
  waiting: number
  shopReasons: string[]
  writers: WriterDto[]
  lastCatalogRunAt: string | null
  lastOrdersRunAt: string | null
}

/**
 * The status of the page from the options and the counters. Pure, so it is
 * tested without a database. The API key never leaves the server.
 */
export function buildStatus(o: ResolvedEmpikOptions, extra: StatusExtra): StatusResponse {
  const { stateCode: _state, additionalFields, ...catalog } = o.catalog
  return {
    demo: o.demo,
    gaps: connectionGaps(o),
    api: { mode: apiMode(o), environment: o.environment, host: apiHost(o), timeoutMs: o.timeoutMs },
    catalog: { ...catalog, additionalFields: Object.keys(additionalFields) },
    orders: { intervalMinutes: o.orders.intervalMinutes, shippingOptionId: o.orders.shippingOptionId, carriers: Object.keys(o.orders.carrierMap).length },
    counts: { offers: extra.offers, orders: extra.orders, noCard: extra.noCard, returns: extra.returns, waiting: extra.waiting },
    shopReasons: extra.shopReasons,
    writers: extra.writers,
    lastCatalogRunAt: extra.lastCatalogRunAt,
    lastOrdersRunAt: extra.lastOrdersRunAt,
  }
}

const one = { take: 1, select: ["id"] }

export async function countOffers(svc: EmpikServiceLike): Promise<OfferCounts> {
  const demo = svc.isDemo()
  const per = await Promise.all(OFFER_STATES.map(async (state) => [state, (await svc.listAndCountEmpikOffers({ state, demo }, one))[1]] as const))
  return { ...(Object.fromEntries(per) as Record<OfferState, number>), total: per.reduce((a, [, n]) => a + n, 0) }
}

/** Variants without an Empik product card. */
export async function countNoCard(svc: EmpikServiceLike): Promise<number> {
  return (await svc.listAndCountEmpikOffers({ demo: svc.isDemo(), listed: false, card: "missing", state: "error" }, one))[1]
}

export async function countOrders(svc: EmpikServiceLike): Promise<OrderCounts> {
  const scope = orderScope(svc.getOptions())
  const per = await Promise.all(ORDER_STATES.map(async (state) => [state, (await svc.listAndCountEmpikOrders({ ...scope, state }, one))[1]] as const))
  return { ...(Object.fromEntries(per) as Record<OrderState, number>), total: per.reduce((a, [, n]) => a + n, 0) }
}

export async function countReturns(svc: EmpikServiceLike): Promise<number> {
  return (await svc.listAndCountEmpikOrders({ ...orderScope(svc.getOptions()), return_open: true }, one))[1]
}

/**
 * The orders that wait for a person: held ones, imports that ran out of
 * attempts, those Empik asks about while the plugin has a question (no
 * stock, an unknown SKU), and imported ones with a note (a missing parcel
 * number, a part cancelled on Empik).
 */
export function waitingFilter(): Record<string, unknown> {
  return {
    $or: [{ state: "held" }, { state: "failed", attempts: { $gte: IMPORT_MAX_ATTEMPTS } }, { state: "new", empik_state: ACCEPTANCE_STATE, problems: { $ne: null } }, { state: "imported", empik_writes: { attention: { $ne: null } } }],
  }
}

export async function countWaiting(svc: EmpikServiceLike): Promise<number> {
  return (await svc.listAndCountEmpikOrders({ ...orderScope(svc.getOptions()), ...waitingFilter() }, one))[1]
}

/** The reasons that hide every offer of the shop, read from a sample of the hidden ones. */
export async function shopReasons(svc: EmpikServiceLike): Promise<string[]> {
  const rows = await svc.listEmpikOffers({ demo: svc.isDemo(), listed: true, active: false }, { take: 50, select: ["id", "inactivity"] })
  return SHOP_REASONS.filter((reason) => rows.some((r) => Array.isArray(r.inactivity) && r.inactivity.includes(reason)))
}

/**
 * Checks the key with `GET /api/account` (Empik asks for at most one such
 * call a day, so only on a click). Never throws: a failure is an answer.
 */
export async function checkConnection(o: ResolvedEmpikOptions, logger?: { warn(msg: string): void }, now: () => Date = () => new Date()): Promise<ConnectionResponse> {
  const checked_at = now().toISOString()
  const client = empikClient(o, [], logger)
  if (!client) return { ok: false, demo: o.demo, status: 0, error: o.environmentRejected ? "blocked" : "missing_key", checked_at }
  try {
    const shop = parseShop(await client.read<unknown>("/api/account"))
    if (!shop) return { ok: false, demo: o.demo, status: 200, error: "Empik GET /api/account: the answer is not a shop", checked_at }
    /* Optional reads: the check passes without them. */
    const carriers = await client.read<unknown>("/api/shipping/carriers").then((b) => parseCodes(b, "carriers"), () => null)
    const logisticClasses = await client.read<unknown>("/api/shipping/logistic_classes").then((b) => parseCodes(b, "logistic_classes"), () => null)
    const wanted = o.catalog.logisticClass
    return { ok: true, demo: o.demo, shop, carriers, logisticClasses, logisticClassFound: wanted && logisticClasses ? logisticClasses.some((c) => c.code === wanted) : null, checked_at }
  } catch (e) {
    return { ok: false, demo: o.demo, status: e instanceof EmpikApiError ? e.status : 0, error: e instanceof Error ? e.message : String(e), checked_at }
  }
}
