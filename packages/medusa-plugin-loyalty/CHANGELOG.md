# Changelog

## 0.1.2 (unreleased)

### Changed

- The plugin tile in the page header is 30 px, up from 28.
- New plugin tile: a white star on amber, the mark Koda Plus draws for the module, in place of the SVG the plugin drew itself; `LOYALTY_COLOR` follows the tile (#BE7900).

## 0.1.1 (2026-10-18)

- The panel has a setup guide.
- Demo data uses merchandise examples.
- README screenshots.
- Shared kit 1.0.9: white label support (a store can hide the Koda Plus byline, prompt, community links and references), the order products cell (thumbnails, a dialog with the order lines, products of carts without an order) and the amount breakdown component are available to the admin pages, and loaders, skeleton rows and the guide got small fixes.

## 0.1.0 (2026-10-08)

### Added

- The first release: points for every placed order (total times `pointsPerPln`, scaled by the tier multiplier), a reward ladder, redemption at `redeemRate` and manual adjustments.
- One page in the admin with the points accounts, the reward ladder, a manual adjustment with a customer search and the latest transactions, in English and Polish.
- The tables keep the names of the original app module (`loyalty_account`, `loyalty_transaction`), so the rows carry over; the migration only adds the `demo` flag.
- A store API with the same response shape the storefront already reads, plus the reward ladder and the redemption route.
- The koda.integration/1 contract with one line per customer with points and the board counter of customers ready for a reward, and demo mode with flagged rows.
