# Empik by Koda Plus

Sell on Empik Marketplace (Poland) from Medusa: your variants as Empik offers with stock and prices kept in step, Empik orders accepted and imported exactly once as Medusa orders, parcel numbers, cancellations and invoices sent back, returns shown, from one page in the admin. Every write to Empik is off until you allow it in the options and a person arms it.

Empik Marketplace runs on Mirakl; the plugin uses the Mirakl seller API on Empik's own hosts.

## Install

```bash
npm install @koda-plus/medusa-plugin-empik
npx medusa db:migrate
```

```ts
module.exports = defineConfig({
  plugins: [
    {
      resolve: "@koda-plus/medusa-plugin-empik",
      options: {
        apiKey: process.env.EMPIK_API_KEY,
        writes: { offers: true, stock: true, acceptance: true, orders: true, orderStatus: true, documents: true },
        demo: process.env.EMPIK_DEMO === "true",
      },
    },
  ],
})
```

Every option is optional and nothing stops Medusa from starting. The admin page says what is missing. Try it first with `demo: true`: a simulated Empik runs in the process, with variants that have no product card, a sample order every half an hour and, after the second one, a return. Nothing reaches Empik. Demo orders reserve no stock, so Medusa does not let you fulfil them.

## Before you go live

1. Generate the API key in the Empik seller panel: your user menu (top right), Klucz API. A new key switches the old one off, also in other tools that use it.
2. Set the delivery charges in the panel: Ustawienia, Konfiguracja wysyłki, Opłaty za wysyłkę. Without them Empik hides every offer of the shop, and the API cannot set them. The admin page warns about it.
3. Give every variant a SKU and an EAN (`ean`, else `barcode`).
4. Check stock and prices in Medusa. Offers you already have on Empik are matched by SKU, and once the stock writer is armed their quantity and price are replaced with the ones from Medusa.

Empik gives sellers a test account on a separate environment, on request: set `environment: "staging"` and use the key of that panel. Only Empik can place test orders there.

## Options

- `apiKey`: the key from the Empik seller panel. Keep it in `.env`.
- `environment`: `production` (default) or `staging`. Any other value blocks the plugin instead of falling back to production.
- `shopId`: only when the key's user has access to several shops.
- `timeoutMs`: how long one Empik call may take, default 30000.
- `catalog.regionId`, `catalog.salesChannelId`: where prices and products come from. Default: the first region in PLN and the default sales channel.
- `catalog.stockBuffer`: units held back from Empik on every variant, default 0.
- `catalog.leadTimeDays`, `catalog.logisticClass`, `catalog.stateCode`: days until shipping, the Empik logistic class code and the offer state code (default `11`, new) on offers the plugin creates. Default for the first two: what the shop has set on Empik. The connection check says whether Empik knows the class.
- `catalog.additionalFields`: custom offer fields by code, the same on every offer the plugin creates, for example the GPSR fields `gpsr-entity-name`, `gpsr-address`, `gpsr-zip-code`, `gpsr-city`, `gpsr-country` and `gpsr-email`.
- `catalog.intervalMinutes`: minutes between offer syncs, default 15.
- `orders.intervalMinutes`: minutes between reads of orders, default 5.
- `orders.shippingOptionId`: the Medusa shipping option imported orders get. Default: none, the shipping method is named after the Empik delivery.
- `orders.carrierMap`: the Empik carrier code per Medusa fulfillment provider id, when the provider name does not say it, for example `{ "manual_manual": "dpd" }`.
- `writes`: the hard switch of each writer (`offers`, `stock`, `acceptance`, `orders`, `orderStatus`, `documents`). Default: all off in live mode, all on in demo mode.
- `demo`: a simulated Empik in the process, rows flagged demo.

## Offers

Every variant of the sales channel is one Empik offer. The variant SKU is the offer SKU, the EAN finds the product card. The job `empik-sync-catalog` runs every `catalog.intervalMinutes` and soon after a product, variant or stock change (and "Sync now" in the admin):

- An offer already on Empik under the same SKU is taken over, never doubled. The plugin changes only its quantity and price, the rest stays as you set it.
- A variant without an offer gets one when Empik has a product card with its EAN, and the variant has a price and stock. Offers the plugin created are updated whole.
- Quantity is the stock in the channel's locations, less the buffer, less the units of Empik orders Medusa does not hold yet (not imported, or an import that failed). A variant without managed stock counts as 999.
- The price is gross, calculated for the region. Empik replaces the whole price setup of an offer when its price changes, so a discount set in the Empik panel is lost with it.
- A variant with a problem (no SKU, no or wrong EAN, no card, no price, a net price, unknown stock, a SKU used twice) is not sent; the admin says why. An offer whose variant left the channel or got such a problem goes to quantity 0. The plugin never deletes offers.
- Empik works through every file on its own time. The plugin reads the result and the error report, and only a confirmed line counts as done. A refused line is shown with Empik's reason and tried again after an hour, or as soon as the value changes.

**Product cards.** An offer needs a card, and the plugin does not create cards. Variants without one are listed, with a CSV file (SKU, EAN, title) for the Empik panel. Once the card appears, the offer follows on its own.

## Orders

The job `empik-sync-orders` reads the orders that changed on Empik into `empik_order`: ids, states, items and the delivery, without personal data. The first read goes 30 days back. Empik has no webhooks for sellers.

### Accepted (the acceptance writer)

An order whose every item is a variant of the store with enough stock is accepted whole. Anything else waits for a decision on the admin page: accept it anyway, or handle it in the Empik panel. The plugin never refuses an order.

### Into Medusa (the orders writer)

An order Empik says is ready to ship becomes a Medusa order: the Empik prices, the address read fresh at import time, the pickup point code, the tax number for the invoice, a captured payment unless it is cash on delivery or Empik has not charged the buyer yet. It is placed like any other order (reservations, `order.placed`), so invoicing and the ERP see it.

- One Medusa order per Empik order, also with two servers: the import is claimed in one SQL statement and the id of the Medusa draft is saved at once. An import that stopped halfway without that id waits for a person instead of risking a second order.
- Orders that were already being packed when the plugin read Empik for the first time wait for a person: somebody may have put them into the store by hand.
- An item that matches no variant, an incomplete address, net prices or another currency hold the order. A failed import is tried 5 times with growing pauses, then waits for a person.
- The order is created with `no_notification` and `metadata.marketplace_order_ref` (`empik:<id>`): if your store sends its own e-mail on `order.placed`, skip the orders that have that key.
- An order cancelled on Empik is cancelled in Medusa while nothing was fulfilled; otherwise it waits for a person. When Empik cancels only a part, the order says which items: change the Medusa order before you ship it.
- Every order row belongs to the Empik account it was read from, so orders of staging never mix with production.

### Back to Empik (the order status writer)

When the whole order has shipped in Medusa, Empik gets the carrier and the parcel number, then "shipped". A shipment without a parcel number waits until it has one, and the order says so. Empik takes one parcel number per order. An order cancelled in Medusa is cancelled on Empik. A write Empik refuses 5 times waits for a person.

### Invoices (the documents writer)

Send the PDF (up to 8 MB) from the order page, or from your own invoicing code:

```ts
import { sendEmpikInvoiceWorkflow } from "@koda-plus/medusa-plugin-empik/workflows/empik/workflows"

await sendEmpikInvoiceWorkflow(container).run({
  input: { medusa_order_id, file_name: "FV-1-2026.pdf", pdf: base64 },
})
```

The same file name is never attached twice. The plugin does not store the file.

### Returns

Returns are read and shown on the order, open ones are counted. Accept them and refund the buyer in the Empik panel.

## Writers

Every write belongs to one writer: `offers`, `stock`, `acceptance`, `orders`, `orderStatus` or `documents`. A run hands the Empik client only the writers that are armed, and the client refuses any write route whose writer it was not given, before the network.

- A writer runs when the option allows it (`writes.<name>`) and a person armed it on the admin page. Switching between demo, staging and production disarms it.
- 5 failures in a row that are not about one item (Empik down, a refused key) stop the writer: the admin shows why, a person arms it again.
- One offer run and one order run at a time across every process: a run holds a lease in the database.

## Not covered

- Creating product cards, refunds, accepting returns and messages with buyers: use the Empik panel.
- Delivery charges and shop settings: Empik has no API for them.
- Accepting part of an order, and several parcel numbers on one order.

## For Koda hosts (koda.integration/1)

The plugin answers the Koda integration contract, read only (no Empik call):

- `GET /admin/empik/integration`: who, the mode, the writers armed, the problems.
- `GET /admin/empik/integration/summary?entity=order&id=...` (or `entity=product`, `ids=` up to 50): one line per Medusa order that came from Empik and per product.
- `GET /admin/empik/integration/attention?scope=orders|products|integration`: orders waiting for a decision, held imports, writes that need a person, open returns, variants kept off Empik, writers stopped after failures.

## Security

The API key never leaves the server: the admin API answers whether one is set and the host it talks to, never the key, and the key is masked in every error. It is sent only to the two Empik hosts. The client refuses any call outside a list of reads and the write routes of the writers armed for it. Personal data of buyers are never stored by the plugin; they live in the Medusa order once imported.

## Uninstall

Set the quantities on Empik to 0 or close the shop in the panel if you stop selling there: without the plugin nobody keeps the stock in step. Disarm the writers and remove the plugin from `medusa-config`. The tables `empik_offer`, `empik_import`, `empik_order` and `empik_writer` stay until you drop them; the Medusa orders stay as they are.

## Compatibility

Medusa 2.12 or later (tested on 2.12.6 and 2.24.1), Node 20 or later.

## License

MIT
