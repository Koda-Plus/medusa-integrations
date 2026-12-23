# Changelog

## 0.1.0 (unreleased)

### Added

- A file provider for Medusa's file module: public files go to Bunny Storage by kind (`images`, `documents`, `videos`, `other`) with a clean name, a random suffix and a SHA-256 checksum; private files (order exports, imports) go to a second storage zone with links signed for 15 minutes or to a fallback provider, never to the CDN; files uploaded earlier stay with the fallback.
- An admin page "Bunny" (`/app/bunny`): counters, folders and files with a picture, size, date and what uses each file (products, variants, categories, collections, orders and your own `usageSources`), search by file or product name, filters for photos, documents, unused and heavy files, drag and drop upload.
- Safe deleting: single files only, only inside the store's folder, only files the store uploaded (`deleteOnlyOwn`), and only after the catalog and the past orders were read again. Off outside production unless `allowDelete` is set.
- Product photos: outside Bunny, gone from the storage, heavy. Moving copies them to Bunny for one product or all of them, with the gallery order and the variant assignments kept.
- CDN traffic of the last 30 days, the share from the cache, the charges of the month and a purge of one file or the store's folder, with an optional scoped API key.
- A card on the product page with the state of the photos, a picture picker ("Add from Bunny") and "Move to Bunny".
- `bunnyImage()` and `bunnySrcSet()` for Bunny Optimizer's Dynamic Image API.
- Demo mode on the store's own product photos, without a request to Bunny and without a change in the products.
- A setup guide, settings, English and Polish.
- koda.integration/1: the manifest, a line per product, three board counters (`photos_missing`, `photos_heavy`, `photos_outside`) and the embeddable card `bunny.product`.
