/**
 * The shapes the admin API answers with, shared by the routes and the admin
 * bundle. Types only, no runtime imports.
 */
import type { Environment, OfferState, OrderState, Origin, WriterKey } from "./constants"
import type { OfferProblem } from "./offer-payload"
import type { ConnectionGap } from "./options"
import type { EmpikWrites, StoredLine, StoredReturn } from "./order-input"
import type { WriterBlocker } from "./writers"

/** How the plugin talks to Empik with these options. */
export type ApiMode = "live" | "sandbox" | "demo" | "missing_key" | "blocked"

export type OfferCounts = Record<OfferState, number> & { total: number }
export type OrderCounts = Record<OrderState, number> & { total: number }

export interface CodeLabel {
  code: string
  label: string
}

export interface StatusResponse {
  demo: boolean
  gaps: ConnectionGap[]
  api: { mode: ApiMode; environment: Environment; host: string; timeoutMs: number }
  catalog: {
    regionId: string | null
    salesChannelId: string | null
    leadTimeDays: number | null
    logisticClass: string | null
    stockBuffer: number
    additionalFields: string[]
    intervalMinutes: number
  }
  orders: { intervalMinutes: number; shippingOptionId: string | null; carriers: number }
  counts: { offers: OfferCounts; orders: OrderCounts; noCard: number; returns: number; waiting: number }
  /** Reasons that keep every offer of the shop hidden (no shipping charges, shop closed). */
  shopReasons: string[]
  writers: WriterDto[]
  /** The end of the last catalog run, or null. */
  lastCatalogRunAt: string | null
  lastOrdersRunAt: string | null
}

/** The shop behind the API key, as `GET /api/account` tells it. */
export interface ShopDto {
  id: string
  name: string
  state: string | null
  open: boolean
  currency: string | null
}

export type ConnectionResponse =
  | {
      ok: true
      demo: boolean
      shop: ShopDto
      /** The carriers and logistic classes of Empik, or null when it did not answer them. */
      carriers: CodeLabel[] | null
      logisticClasses: CodeLabel[] | null
      /** Whether `catalog.logisticClass` is one of them; null without that option or without the list. */
      logisticClassFound: boolean | null
      checked_at: string
    }
  | { ok: false; demo: boolean; status: number; error: string; checked_at: string }

/** One writer as the admin shows it. */
export interface WriterDto {
  key: WriterKey
  /** The hard switch (`writes.<key>`). */
  allowed: boolean
  /** Armed by a person in the current mode. */
  requested: boolean
  /** Both on and nothing blocking: it writes. */
  effective: boolean
  blockers: WriterBlocker[]
  modeChanged: boolean
  changedBy: string | null
  changedAt: string | null
  failureStreak: number
  lastFailure: string | null
  lastFailureAt: string | null
  trippedAt: string | null
  tripReason: string | null
  lastSuccessAt: string | null
}

export interface WritersResponse {
  writers: WriterDto[]
}

export type CatalogRunResult =
  | {
      status: "ran"
      demo: boolean
      variants: number
      /** Variants a problem keeps off Empik. */
      blocked: number
      /** Offers of the shop found on Empik for variants of the store in this run. */
      matched: number
      /** Lines sent to Empik in this run, per file. Their result comes with the next runs. */
      sent: { offers: number; stock: number; prices: number }
      /** Lines of earlier (and quick) imports Empik took and refused. */
      accepted: number
      refused: number
      /** Changes waiting for a writer that is off. */
      waiting: number
      /** Imports Empik is still working through. */
      pending: number
      writers: { offers: boolean; stock: boolean }
      errors: string[]
      duration_ms: number
    }
  | { status: "failed"; error: string; code: string | null }
  | { status: "skipped"; reason: "running" }

/** One variant as an Empik offer, for the admin. */
export interface OfferDto {
  id: string
  sku: string | null
  ean: string | null
  variantId: string
  productId: string
  title: string
  state: OfferState
  problems: OfferProblem[]
  origin: Origin | null
  listed: boolean
  /** Buyers see it; null before Empik said. */
  active: boolean | null
  /** Why they do not, as Empik codes. */
  inactivity: string[]
  /** Major units, as sent. */
  price: { amount: number; currency_code: string } | null
  quantity: number | null
  offerId: string | null
  lastError: string | null
  syncedAt: string | null
  demo: boolean
}

export interface OffersResponse {
  offers: OfferDto[]
  count: number
  limit: number
  offset: number
}

export type OrderRunResult =
  | {
      status: "ran"
      demo: boolean
      /** Orders Empik changed since the last read. */
      read: number
      accepted: number
      imported: number
      failed: number
      held: number
      released: number
      canceled: number
      /** Order writes Empik took (parcel, shipped, cancelled). */
      sent: number
      writeFailed: number
      returns: number
      writers: { acceptance: boolean; orders: boolean; orderStatus: boolean }
      errors: string[]
      duration_ms: number
    }
  | { status: "failed"; error: string }
  | { status: "skipped"; reason: "running" }

/** One Empik order for the admin: no personal data. */
export interface OrderDto {
  id: string
  empikOrderId: string
  state: OrderState
  empikState: string | null
  total: { amount: number; currency_code: string } | null
  items: number
  lines: StoredLine[]
  delivery: { name?: string; code?: string | null; price?: number; cod?: boolean; point?: string | null } | null
  medusaOrderId: string | null
  problems: string[]
  lastError: string | null
  attempts: number
  writes: EmpikWrites | null
  returns: StoredReturn[]
  orderedAt: string | null
  shipBy: string | null
  importedAt: string | null
  demo: boolean
}

export interface OrdersResponse {
  orders: OrderDto[]
  count: number
  limit: number
  offset: number
}
