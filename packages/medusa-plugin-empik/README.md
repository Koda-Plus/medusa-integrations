# Empik by Koda Plus

Your Medusa catalog on Empik.pl, the Polish marketplace: variants sent as Empik products with prices and stock kept in step, Empik orders imported exactly once as Medusa orders, seller status and tracking sent back, from one page in the admin. Every write to Empik is off until you allow it in the options and a person arms it.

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
        catalog: {
          dispatchTime: { unit: "day", period: 1 },
        },
        writes: { products: true, stock: true, orders: true, orderStatus: true },
        demo: process.env.EMPIK_DEMO === "true",
      },
    },
  ],
})
```

Every option is optional and nothing stops Medusa from starting. The admin page says what is missing. Try it first with `demo: true`: a simulated Empik runs in the process, sample orders arrive every 30 minutes, nothing reaches Empik.

## Options

- `apiKey`: the key from Panel Empik (Metoda integracji, Własna integracja po API). Keep it in `.env`.
- `market`: `pl` (default) or `de`, sent as `X-EMPIK-MARKET`.
- `baseUrl`: the Shop API address, https only. Default: production, `https://empik.pl/svc/shop-api`. Set it to the sandbox address Empik support gives you while testing. An address that is not https is refused and nothing is written.
- `timeoutMs`: how long one Empik call may take, default 15000.
- `catalog.regionId`, `catalog.salesChannelId`: where prices and products come from. Default: the first region in the market currency (PLN for `pl`, EUR for `de`) and the default sales channel.
- `catalog.dispatchTime`: `{ unit: "hour" | "day" | "month", period }`, default one day.
- `catalog.deliveryPriceList`: the name of the Empik delivery price list of the products. Default: the shop's default list. The connection check says whether Empik knows the name.
- `catalog.intervalMinutes`: minutes between catalog syncs, default 15.
- `orders.intervalMinutes`: minutes between reads of new orders, default 5.
- `orders.shippingOptionId`: the Medusa shipping option imported orders get. Default: none, the shipping method is named after the Empik delivery.
- `orders.carrierMap`: the Empik carrier per Medusa fulfillment provider id, when the provider name does not say it, for example `{ "manual_manual": "inpost" }`. Without it the carrier is guessed from the provider and the shipping method name, then from the Empik pickup point, else `other`.
- `writes`: the hard switch of each writer (`products`, `stock`, `orders`, `orderStatus`, `hooks`). Default: all off in live mode, all on in demo mode.
- `webhooks.url`, `webhooks.token`: the public https address of this backend and a shared secret of 32 to 400 characters (keep it in `.env`). Optional, see Webhooks.
- `demo`: a simulated Empik API in the process, rows flagged demo. Nothing reaches Empik.

## The catalog

Every variant of the sales channel is one Empik product, known to Empik by the variant id (`externalId`), which never changes when a SKU does. The job `empik-sync-catalog` runs every `catalog.intervalMinutes` and soon after a product, variant or stock change (and "Sync now" in the admin):

- Name (up to 150 characters, cut at a word), HTML description, images (https only, never local addresses), the category path of the store, the options as attributes, the variants of one product grouped, the weight, the dispatch time and the delivery price list. A product is sent again only when this content changed (a hash per row).
- Price (gross, calculated for the region) and stock (the channel's locations; a variant without managed stock counts as 999) go in batches of 100, only when they changed.
- A variant with a problem (no title, no price, a price out of range, no images, no stock information, a description too long) is not sent; the admin says why in one sentence.
- A variant that left the channel, or got a problem after it was on Empik, turns inactive on Empik. Empik has no delete; the plugin never archives, because archiving is final. A demo run never takes over products that are already on Empik in live mode.

The products writer sends the content, the stock writer sends price and stock. Each one runs only while armed.

## Orders

The job `empik-sync-orders` reads the Empik inbox of order changes every `orders.intervalMinutes` (sooner after a webhook) into `empik_order`: the Empik id, the statuses, the items and the delivery, without personal data. The changes are marked read on Empik only after they are saved, and only when the orders writer is armed. Empik answers the 500 oldest unread changes: while the orders writer is not armed, newer orders wait, and the run says so.

### Into Medusa (the orders writer)

When the orders writer is armed, every `purchased` Empik order becomes a Medusa order: the Empik prices, the address read fresh from Empik at import time, the shipping method, a captured payment for a purchase that is not cash on delivery. The order is placed like any other (reservations, `order.placed`), so invoicing and the ERP see it.

- One Medusa order per Empik order, also with two servers: the import is claimed in one SQL statement and the id of the Medusa draft is saved at once. An import that stopped halfway without that id waits for a person instead of risking a second order.
- An item whose variant is gone, a missing address or a currency other than the region's holds the order for a person. A failed import is tried 5 times in all, with growing pauses, then waits for a person. "Retry" on the order puts it back.
- The order is created with `no_notification` and `metadata.marketplace_order_ref` (`empik:<id>`): if your store sends its own confirmation e-mail on `order.placed`, skip the orders that have that key.
- An order Empik cancels is cancelled in Medusa while nothing was shipped; a shipped one waits for a person.

### Back to Empik (the order status writer)

When the order status writer is armed, Empik hears what happens to imported orders: the Medusa order number and "in progress" right after the import, the carrier and parcel number with "sent" when a fulfillment ships in Medusa, "cancelled" when the order is cancelled in Medusa. A write Empik refuses 5 times waits for a person: "Resume the writes to Empik" on the order sends it again.

## Writers

Every write to Empik belongs to one writer: `products`, `stock`, `orders`, `orderStatus` and `hooks`. A run hands the Empik client only the writers that are armed, and the client refuses any write route whose writer it was not given, before the network.

- A writer runs when the option allows it (`writes.<name>`) and a person armed it on the admin page. Switching between demo, the sandbox and production disarms it.
- 5 failures in a row that are not about one item (Empik down, a refused key) stop the writer: the admin shows why, a person arms it again.
- One catalog run and one orders run at a time across every process: a run holds a lease in the database.

## Webhooks

Optional: with `webhooks.url` and `webhooks.token` set and the hooks writer armed, "Register" on the admin page tells Empik to call `<url>/hooks/empik/<hook>` on new orders, order status changes and products that need a sync. A call only wakes the next run early (at most once in 30 seconds): its body is never trusted, the plugin reads Empik itself. A call without the right token gets 401. Polling keeps running, so a missed call costs at most one interval.

## For Koda hosts (koda.integration/1)

The plugin answers the Koda integration contract, read only (no Empik call):

- `GET /admin/empik/integration`: who, the mode, the writers armed, the problems.
- `GET /admin/empik/integration/summary?entity=order&id=...` (or `entity=product`, `ids=` up to 50): one line per Medusa order that came from Empik (where it stands between Medusa and Empik) and per product (its variants on Empik).
- `GET /admin/empik/integration/attention?scope=orders|products|integration`: imports that wait for a person, status writes that need a person, variants kept off Empik by an error, writers stopped after failures.

## Security

The API key and the webhook token never leave the server: the admin API answers whether one is set and the host it talks to, never the key, and the key is masked in every error. The Empik client refuses any call outside a whitelist of reads and the write routes of the writers armed for it. The webhook token is compared in constant time. Personal data of buyers are never stored by the plugin; they live in the Medusa order once imported.

## Uninstall

Disarm the writers, remove the webhooks on the admin page, then remove the plugin from `medusa-config`. The tables `empik_product`, `empik_order` and `empik_writer` stay until you drop them; the Medusa orders stay as they are. Products already on Empik stay there: set them inactive in Panel Empik if you leave Empik.

## Compatibility

Medusa 2.12 or later (tested on 2.15.3), Node 20 or later. The Empik Shop API as published on 2026-12-08.

## License

MIT
