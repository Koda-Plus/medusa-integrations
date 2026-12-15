/**
 * Constants of the Empik module. ZERO IMPORTS on purpose: this file is
 * shared by the server and the admin bundle without a build step.
 */

/** Container key of the module service. */
export const EMPIK_MODULE = "empik"

/* TABLE NAMES, namespaced. */
export const OFFER_TABLE = "empik_offer"
export const ORDER_TABLE = "empik_order"
export const IMPORT_TABLE = "empik_import"
export const WRITER_TABLE = "empik_writer"

/* ------------------------------------------------------------------ */
/* Empik Marketplace runs on Mirakl: the Mirakl seller API, two hosts.   */
/* ------------------------------------------------------------------ */

export const ENVIRONMENTS = ["production", "staging"] as const
export type Environment = (typeof ENVIRONMENTS)[number]

export function isEnvironment(value: unknown): value is Environment {
  return typeof value === "string" && (ENVIRONMENTS as readonly string[]).includes(value)
}

/** A closed list, never a free address: the key goes to these two hosts only. */
export const EMPIK_HOSTS: Record<Environment, string> = {
  production: "https://marketplace.empik.com",
  staging: "https://stg1.marketplace.empik.com",
}

/** Empik sells in Poland, in zloty. */
export const CURRENCY = "pln"
export const COUNTRY = "pl"

/** `state_code` of a new item. */
export const STATE_NEW = "11"
/** Document type of a sales invoice. */
export const INVOICE_TYPE = "CUSTOMER_INVOICE"

export const LIMITS = {
  /** Rows of one page of offers, orders and returns. */
  page: 100,
  /** References of one product card lookup. */
  references: 100,
  /** Offers of one create or update call (one call per run). */
  offersPerCall: 1000,
  sku: 40,
  trackingNumber: 100,
  invoiceBytes: 8 * 1024 * 1024,
} as const

/**
 * The writers: each one makes a kind of change, each one is off by default
 * and armed in the admin. The client refuses a write path whose writer it
 * was not built with.
 *
 *   offers       create offers on existing Empik product cards, update the ones the plugin created
 *   stock        quantity and price of every matched offer
 *   acceptance   accept Empik orders whose items the store has
 *   orders       import Empik orders into Medusa (nothing is written to Empik)
 *   orderStatus  carrier, parcel number, shipped and cancelled
 *   documents    invoices attached to Empik orders
 */
export const WRITERS = ["offers", "stock", "acceptance", "orders", "orderStatus", "documents"] as const
export type WriterKey = (typeof WRITERS)[number]

export function isWriterKey(value: unknown): value is WriterKey {
  return typeof value === "string" && (WRITERS as readonly string[]).includes(value)
}

/** Every job wakes every 5 minutes and decides by itself whether a run is due. */
export const JOB_SCHEDULE = "*/5 * * * *"

/** Sent by the admin routes when something that changes the offers changed, so a separate worker hears it. */
export const CATALOG_CHANGED_EVENT = "empik.catalog-changed"

/**
 * The state of one variant as an Empik offer:
 *
 *   pending   known to the plugin, no offer on Empik yet
 *   sending   sent, Empik is still working through the import
 *   synced    on Empik with the values sent last
 *   error     Empik refused it or a problem blocks it
 *   inactive  quantity 0: it left the channel, or never was on Empik and is gone
 */
export const OFFER_STATES = ["pending", "sending", "synced", "error", "inactive"] as const
export type OfferState = (typeof OFFER_STATES)[number]

export function isOfferState(value: unknown): value is OfferState {
  return typeof value === "string" && (OFFER_STATES as readonly string[]).includes(value)
}

/** Who made the offer: `plugin` offers are updated whole, `adopted` ones only ever get quantity and price. */
export const ORIGINS = ["plugin", "adopted"] as const
export type Origin = (typeof ORIGINS)[number]

/**
 * The state of one Empik order in the plugin:
 *
 *   new       read from Empik, not imported yet
 *   importing claimed by a run that creates the Medusa order now
 *   imported  a Medusa order exists for it
 *   held      waits for a person (an item that matches no variant, a half done import)
 *   failed    the last import attempt failed, it is retried
 *   ignored   left out (cancelled or refused before the import, or by a person)
 */
export const ORDER_STATES = ["new", "importing", "imported", "held", "failed", "ignored"] as const
export type OrderState = (typeof ORDER_STATES)[number]

export function isOrderState(value: unknown): value is OrderState {
  return typeof value === "string" && (ORDER_STATES as readonly string[]).includes(value)
}
