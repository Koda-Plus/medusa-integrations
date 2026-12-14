# Changelog

## 0.2.1 (unreleased)

### Changed

- The plugin tile in the page header is 30 px, up from 28.
- New plugin tile: two white speech bubbles on violet, the mark Koda Plus draws for the module, in place of the SVG the plugin drew itself; `NEGOTIATIONS_COLOR` follows the tile (#B65ADC).

## 0.2.0 (2026-11-11)

- Removed: the `references` option, the "Running in N stores" badge, the store cards at the end of the setup guide and the "Add your store" button. A `references` key left in the options is ignored.

## 0.1.2 (2026-10-18)

- Shared kit 1.0.9: white label support (a store can hide the Koda Plus byline, prompt, community links and references), the order products cell (thumbnails, a dialog with the order lines, products of carts without an order) and the amount breakdown component are available to the admin pages, and loaders, skeleton rows and the guide got small fixes.

## 0.1.1 (2026-10-07)

### Fixed

- Admin pages work when the plugin is installed from npm: the admin libraries are optional peers, so the app keeps the copies of Medusa's dashboard instead of a second, newer copy.

### Changed

- The admin page runs on the shared Koda Plus kit 1.0.1: the setup prompt pins this exact version, checks the package signatures (`npm audit signatures`) and shows the note before saving it; the prompt is copied only with its Copy button.
- `prepublishOnly` runs the typecheck too.
- The package ships its type declarations (`.d.ts`), so TypeScript projects get types for the module, the workflows and the admin helpers.
- README links are absolute, so they work on npm and medusajs.com.

## 0.1.0 (2026-10-06)

First public release, a generic version of the negotiations module Koda Plus built for its B2B demo store (medusa.koda.plus).

- Store API for logged-in customers (`/store/negotiations`): open a thread about a product, a variant or the customer's own cart with a quantity, an optional target price and a message; list, read, reply with a new target, accept the team's counter offer (with the price the customer saw), decline. Ownership checked on every route, one open thread per subject, caps and rate limits per customer, stable error codes.
- The status machine of the original module (`open`, `counter_offered`, `accepted`, `rejected`, `expired`) with every move as one conditional update plus its message in a transaction: two moves can never both close a thread.
- Admin page with Panel (counters, the queue with filters and search, the thread drawer with the conversation, counter offers with an optional validity, accept, reject, internal notes, cart lines), Setup guide (storefront calls, events, expiry, the writer, go-live checklist, troubleshooting) and Settings (options in use, expiry, the writer and its plan, history). Widgets on the product page, the customer page and above the order list.
- Expiry: active threads expire after `expiryDays` without a move, or when a counter offer's own validity runs out; hourly job, system message, `negotiation.expired`.
- Six events with a documented, stable payload: `negotiation.opened`, `.message_added`, `.countered`, `.accepted`, `.rejected`, `.expired`.
- Exact money: integer minor units with the currency code, decimal text in the APIs and events, no `bigNumber`.
- Draft order writer (`writers.draftOrders`), off by default: two switches, a plan with the exact `createOrderWorkflow` input, a dry run, a cap per run, exactly once per thread, a lookup after an interrupted run, simulated in demo mode.
- Demo mode: nine negotiations built from the store's catalog and customers, flagged `demo`, rebuilt daily, never shown to customers, never mixed with real threads.
- Admin in English and Polish, workflows for every move, the expiry pass and the writer.
- One migration (`Migration20261007100000`) that creates the tables when missing and otherwise only adds columns and tables, so stores with the app module's `negotiation` and `negotiation_message` upgrade in place; old rows keep working (their single price and Polish system notes are read as they are).
