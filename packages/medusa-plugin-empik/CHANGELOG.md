# Changelog

## 0.1.0 (unreleased)

### Added

- The Empik module with its tables (`empik_offer`, `empik_import`, `empik_order`, `empik_writer`) and options: `apiKey`, `environment` (production or staging), `shopId`, `timeoutMs`, `catalog`, `orders`, `writes`, `demo`. Missing or broken options never stop Medusa from starting, an unknown environment never falls back to production.
- The client of the Mirakl seller API on the Empik hosts: retries for network errors, 5xx and 429 (as long as Empik says), messages with the key masked, and a barrier that refuses anything outside the read list and the write routes of armed writers.
- Writers `offers`, `stock`, `acceptance`, `orders`, `orderStatus` and `documents`: allowed by `writes.*`, armed by a person in the admin, disarmed when the mode changes, stopped after 5 failures in a row; one offer run and one order run at a time across processes (a lease in the database).
- Offers (job `empik-sync-catalog`, workflow `syncEmpikCatalogWorkflow`, "Sync now"): variants matched by SKU, offers found on Empik taken over with quantity and price only, new ones created on existing product cards (by EAN), changes sent as files whose results and error reports are read back, problems per variant, a CSV of variants without a product card, units of orders not imported yet held back.
- Orders (job `empik-sync-orders`, workflow `syncEmpikOrdersWorkflow`): whole orders accepted when the store has every item, the rest waiting for a decision; orders ready to ship imported exactly once as Medusa orders (SQL claim, the draft id saved at once, retries with pauses, then a person) without storing personal data; `no_notification` and `metadata.marketplace_order_ref`; Empik cancellations cancel Medusa orders that were not fulfilled.
- Back to Empik: carrier, parcel number and "shipped" once the whole order left, cancellations, invoices from the order page or with `sendEmpikInvoiceWorkflow`. Returns read and shown.
- The admin page under Extensions in English and Polish: orders with decisions, offers, writers, connection, the setup guide and the options in use; widgets on the product and order pages. Demo mode simulates Empik with missing product cards, orders and a return.
- The koda.integration/1 contract: `GET /admin/empik/integration`, `/summary` and `/attention`, read only.
