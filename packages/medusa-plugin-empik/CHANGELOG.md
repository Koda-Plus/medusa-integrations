# Changelog

## 0.1.0 (unreleased)

### Added

- The Empik module with its tables (`empik_product`, `empik_order`, `empik_writer`) and options: `apiKey`, `market`, `baseUrl` (sandbox), `timeoutMs`, `catalog` (region, sales channel, dispatch time, delivery price list, sync interval), `orders` (read interval, shipping option, carrier map), `writes`, `webhooks`, `demo`. Missing or broken options never stop Medusa from starting.
- The Empik Shop API client: Bearer key, market header, retries for network errors, 5xx and 429, Empik error messages with the key masked, and a barrier that refuses anything outside the read whitelist and the write routes of armed writers.
- Writers `products`, `stock`, `orders`, `orderStatus` and `hooks`: allowed by `writes.*`, armed by a person in the admin, disarmed when the mode changes, stopped after 5 failures in a row; one catalog run and one orders run at a time across processes (a lease in the database).
- The catalog sync (job `empik-sync-catalog`, workflow `syncEmpikCatalogWorkflow`, "Sync now"): one Empik product per variant with the variant id as `externalId`, content sent only when its hash changed, price and stock in batches of 100, problems per variant, variants that left the channel set inactive (never archived). Product, variant and stock changes wake the next run; admin changes reach a separate worker as the event `empik.catalog-changed`.
- Orders (job `empik-sync-orders`, workflow `syncEmpikOrdersWorkflow`): the Empik inbox read into `empik_order` without personal data and marked read after saving; `purchased` orders imported exactly once as Medusa orders (SQL claim, the draft id saved at once, retries with pauses, then a person), `no_notification` and `metadata.marketplace_order_ref`; Empik cancellations cancel unshipped Medusa orders.
- Back to Empik: the Medusa order number and "in progress" after the import, carrier and parcel number with "sent" after a shipment, the cancellation, queued per order and merged in SQL.
- Webhooks: `POST /hooks/empik/<hook>` checks the token in constant time and only wakes the next run; registration and removal from the admin.
- The connection check (`GET /me`, scopes, markets, delivery price lists) and the admin page under Extensions in English and Polish: orders, products, writers, connection, webhooks, the setup guide and the options in use; widgets on the product and order pages. Demo mode simulates the Empik API with sample orders.
- The koda.integration/1 contract: `GET /admin/empik/integration`, `/summary` and `/attention`, read only.
