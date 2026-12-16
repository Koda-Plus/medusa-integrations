# Changelog

## 0.1.1 (2026-12-16)

### Changed

- `feed.brand` from metadata reads the variant metadata when the product has no brand, so catalogs that keep `brand` per variant get `Marka`.
- `Kod producenta` takes the variant metadata `mpn` when the MID code is empty.
- No `ean_missing` warning for a variant with a brand and a manufacturer code (MID code or `mpn`): Ceneo identifies it by the two. A SKU alone still warns.
- The plugin tile in the page header is 30 px, up from 28.
- New plugin tile: the Ceneo "C" in white on Ceneo orange, in place of the orange letter on a white tile.

## 0.1.0 (2026-12-08)

### Added

- The Ceneo module with its tables (`ceneo_feed`, `ceneo_offer`) and options: `feed` (token, product URL template, region, sales channel, offer id, `avail` values, out of stock handling, build interval), `reviews` (Zaufane Opinie account GUID, survey delay), `apiKey`, `timeoutMs`, `demo`. Missing or broken options never stop Medusa from starting.
- The Ceneo XML feed: built by the `ceneo-build-feed` job (every `feed.intervalMinutes` and after product changes) or the "Build now" button, served from the table at `GET /ceneo/feed/<token>.xml` with an ETag. Calculated gross prices of the region in PLN, availability and stock from the channel's locations, the product URL template, images, description, `EAN` and `Kod producenta`. Problems per variant on the offer rows; an offer with an error never reaches the file. Offer ids are never reused for another variant. An unchanged file adds no new build row; old builds are pruned.
- The workflow `buildCeneoFeedWorkflow` (export `./workflows`).
- Ceneo categories: the tables `ceneo_category` and `ceneo_category_map`, the nightly job `ceneo-sync-categories` and the workflow `syncCeneoCategoriesWorkflow`, the mapping of Medusa categories in the admin (a mapping covers the subtree), the Ceneo path and id in the feed. Options `feed.includeUnmapped` and `feed.brand`; the brand goes to the feed as `Marka`.
- Zaufane Opinie: `POST /store/ceneo/consent` keeps the survey answer per cart in `ceneo_consent` (pruned after 90 days by `ceneo-prune-consents`), `GET /store/ceneo/transaction` gives the `_ceneo('transaction')` payload for the order of the cart (24 hours, e-mail only with consent, feed offer ids). Store routes refuse `ceneo_*` metadata keys. The README has the Next.js storefront code; Settings counts the last 30 days.
- The Ceneo API client (token cache with single flight, retries, masking, a whitelist of read methods) and Kup Teraz read side: `ceneo_order` filled every 5 minutes by `ceneo-sync-orders` (workflow `syncCeneoOrdersWorkflow`), items matched to variants by the feed offer id, the order list and detail in the admin (personal data read from Ceneo on demand, never stored), the API key test with execution limits, and a simulated account for `demo: true`.
- The offers list in the admin (state filters, search, pages), the product widget, and the action that takes an id over from a deleted variant.
- Warnings for a `/` in a SKU or handle used in the address, a missing brand, an unmapped or removed category. HTML descriptions are never cut inside a tag.
- The admin page under Extensions in English and Polish: offer counters, the feed card (address to paste into Panel Ceneo, what it still needs, the last build), the setup guide and the options in use.
- Kup Teraz into Medusa (the orders writer): matched orders in `orders.importStates` become Medusa orders (Ceneo gross prices, addresses, shipping option, a captured payment for `orders.paidPaymentTypes`), claimed in SQL so two servers never create two orders; failed imports retried with pauses, then held for a person; "Retry" in the admin; orders cancelled at Ceneo (`orders.canceledStates`) cancelled in Medusa while not shipped. The order widget links a Medusa order to its Ceneo row.
- Kup Teraz back to Ceneo (the status writer): the store's order number and the confirmation after the import, the parcel number (`orders.carrierId`) or "sent" after a shipment, the cancellation (`orders.cancelReason`), queued per order and merged in SQL so a run never overwrites an event.
- Writers `orders`, `status`, `bids` and `promo`: allowed by `writes.*`, armed by a person in the admin, stopped after 5 failures in a row, one run at a time across processes; the client sends a write method only while its writer is armed.
- CPC: the `ceneo_bid` table, the hourly job `ceneo-cpc` (workflow `runCeneoCpcWorkflow`), bids and the top 10 read per offer, targets per offer and per Ceneo category with one step per run within `cpc.maxBid` and `cpc.maxBidChangePercent`, promotion texts, the CPC section of the admin page.
- One feed build at a time across processes (a lease in the database, also for the id move); "Build now" answers `started` when a build outlasts 20 seconds; admin changes to what the feed holds reach a separate worker as the event `ceneo.catalog-changed`. The model indexes carry the names of the migrations, so `db:generate` finds no difference.
- The Ceneo "C" from the logo on ceneo.pl, in Ceneo orange on a white tile, as the plugin icon in the sidebar, on the page and in the widgets.
- Net prices (B2B stores): the feed adds the VAT rates of Poland from Medusa's tax module, so Ceneo gets gross prices; `price_net` only when no rate exists.
- koda.integration/1: `GET /admin/ceneo/integration`, `/summary` (orders from Kup Teraz, products in the feed) and `/attention` (held imports, status writes that need a person, offers with errors, stopped writers).
