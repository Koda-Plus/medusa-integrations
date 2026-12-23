# Bunny by Koda Plus

[bunny.net](https://bunny.net) storage and CDN for a [Medusa](https://medusajs.com) v2 store. A file provider that uploads product photos and documents to Bunny Storage and keeps private files off the CDN, and an admin page that shows every file with what uses it, uploads, deletes safely, moves the product photos you already have to Bunny and shows the CDN traffic.

![The Bunny page in the Medusa admin: counters, product photos, files with what uses them](https://raw.githubusercontent.com/Koda-Plus/medusa-integrations/main/packages/medusa-plugin-bunny/docs/admin-bunny.png)

**Live demo:** [medusa.koda.plus/app/bunny](https://medusa.koda.plus/app/bunny?demo=en) runs the plugin in demo mode on the photos of a sample store.

## What it does

Medusa stores the address of a photo and forgets about the file. After a year nobody knows which files are still used, which product shows an empty frame and why the product page weighs 12 MB. The plugin answers these questions where the products are:

- **Product photos:** which ones live outside Bunny, which are gone from the storage although a product still shows them, which are too heavy. "Move to Bunny" copies the photos of one product, or of all of them, and points the products at the copies. The order of the gallery and the variant assignments stay.
- **Files:** the folders of the zone with a picture, size, date and what uses each file: products, variants, categories, collections, also addresses inside descriptions and metadata. Search by file or product name, filters for photos, documents, unused and heavy files, drag and drop upload.
- **Safe deleting:** right before a delete the plugin reads the catalog and the past orders again and refuses when something still uses the file.
- **CDN traffic:** thirty days of data and requests, the share served from the cache, the charges of the month, and a cache purge for one file or the store's folder (with an optional API key).
- **On the product page:** a card with the state of the product's photos, "Add from Bunny" with a picture picker, and "Move to Bunny".

## Features

- **One folder only.** A storage password opens the whole zone. With the `folder` option the plugin checks every path against that folder before a request leaves the server, so a zone can be shared with other projects.
- **Never a folder delete.** Bunny deletes a directory with everything in it when a path happens to be one. The plugin lists the parent first and deletes single files only, by default only the ones this store uploaded.
- **Private files stay private.** Order exports hold customers' data. They go to a second storage zone without a pull zone, with links signed for 15 minutes, or to a fallback provider. With neither, the upload is refused with a clear message; it never lands on the public CDN.
- **Existing stores can switch.** Files uploaded before Bunny stay with the provider you name as `fallback`, and old photos move when you decide.
- **New name for every upload.** A CDN keeps a file for days, so a replaced photo under the same name would show the old one. Names are cleaned (`Plecak Szary.JPG` becomes `plecak-szary-1f0c2a9b.jpg`) and get a random suffix.
- **Checked uploads:** SHA-256 checksum on every file, HTML and scripts refused, a size limit in the panel.
- **Demo mode** on the store's own product photos: no request to Bunny, no change in the products.
- **Image helpers** for the storefront: `bunnyImage()` and `bunnySrcSet()` for Bunny Optimizer.
- **Admin in English and Polish**, a setup guide with live step states, settings, and the koda.integration/1 contract for Koda Plus hosts.

## Requirements

- Medusa 2.12 or newer (built and tested on 2.13 and 2.15), Node.js 20 or newer.
- A bunny.net account with a storage zone and a pull zone connected to it.

## Installation

```bash
npm install @koda-plus/medusa-plugin-bunny
```

No migration: the plugin keeps no tables.

## Configuration

One options object serves the plugin and its file provider:

```ts
// medusa-config.ts
const BUNNY = {
  storageZone: process.env.BUNNY_STORAGE_ZONE,
  storagePassword: process.env.BUNNY_STORAGE_PASSWORD,
  cdnUrl: process.env.BUNNY_CDN_URL,
  // Order exports and imports: a second zone WITHOUT a pull zone
  privateZone: {
    storageZone: process.env.BUNNY_PRIVATE_ZONE,
    storagePassword: process.env.BUNNY_PRIVATE_PASSWORD,
  },
  backendUrl: process.env.MEDUSA_BACKEND_URL,
}

module.exports = defineConfig({
  plugins: [{ resolve: "@koda-plus/medusa-plugin-bunny", options: BUNNY }],
  modules: [
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          {
            resolve: "@koda-plus/medusa-plugin-bunny/providers/bunny",
            id: "bunny",
            options: BUNNY,
          },
        ],
      },
    },
  ],
})
```

```bash
# .env of the backend
BUNNY_STORAGE_ZONE=my-store
BUNNY_STORAGE_PASSWORD=<the zone's password, Access tab>
BUNNY_CDN_URL=https://my-store.b-cdn.net
```

A missing value never breaks the boot: the page shows the setup.

### Switching from S3, R2 or local files

Medusa has one file provider. Name the previous one as the fallback of this one, with the options it had. It keeps the files it already has, and the private ones when there is no `privateZone`:

```ts
options: {
  ...BUNNY,
  fallback: {
    resolve: "@medusajs/medusa/file-s3",
    options: { /* the options you had */ },
  },
},
```

### Options

- `storageZone`: the name of the storage zone. Default: `BUNNY_STORAGE_ZONE`.
- `storagePassword`: the password of the zone (Storage zone, Access), not the account API key. Server side only. Default: `BUNNY_STORAGE_PASSWORD`.
- `region`: the main region of the zone: `de` (default), `uk`, `ny`, `la`, `sg`, `se`, `br`, `jh`, `syd`. Default: `BUNNY_STORAGE_REGION`.
- `cdnUrl`: the public address of the files, the hostname of the pull zone or your own. Default: `BUNNY_CDN_URL`.
- `cdnAliases`: other addresses of the same files, so their use is recognised.
- `folder`: the one folder of the zone the store works in. Default: the whole zone.
- `privateZone`: a second storage zone (`storageZone`, `storagePassword`, `region`) without a pull zone, for private files.
- `backendUrl`: the public address of the backend, for the links to private files. Default: `MEDUSA_BACKEND_URL`.
- `fallback`: `{ resolve, options }` of the provider that keeps the older files, read by the provider only.
- `apiKey`: a bunny.net API key for the traffic and the cache purge. Optional. Default: `BUNNY_API_KEY`.
- `pullZoneId`: the pull zone to read. Default: the one that serves `cdnUrl`.
- `optimizer`: `true` when Bunny Optimizer with the Dynamic Image API is on; the admin then loads small pictures. Default: asked from Bunny when `apiKey` is set.
- `allowDelete`: deleting in the panel. Default: only with `NODE_ENV=production`, because a local database does not know what the live store uses.
- `deleteOnlyOwn`: delete only files this store uploaded, recognised by the suffix of the name. Default `true`.
- `usageSources`: functions that name the files your own modules use (below).
- `leaveHosts`: hosts whose photos stay where they are, for example a PIM. They are not offered to move.
- `maxUploadMb`: the largest file the panel uploads. Default 60.
- `heavyImageKb`: photos above this size are marked as heavy. Default 1024.
- `timeoutMs`: timeout of one request. Default 20000.
- `demo`: `true` shows sample files; never turned on by a missing key.

## Setup in brief

1. In bunny.net add a storage zone in the region closest to the backend and connect a pull zone to it.
2. Add a second storage zone without a pull zone for private files, or keep your previous provider as the fallback.
3. Set the variables on the backend, add the plugin and the provider to `medusa-config.ts`, redeploy.
4. Open Bunny in the admin sidebar. The badge says "New photos go to Bunny" when the provider is registered.
5. Optional: a scoped API key with `StorageZone.Read`, `PullZone.Read`, `PullZone.Statistics` and `PullZone.Purge` as `BUNNY_API_KEY`.
6. Move the photos you already have under Product photos.

## Files your own modules use

The plugin reads Medusa's catalog and orders. Tell it about your own tables, and their files count as used and cannot be deleted:

```ts
usageSources: [
  async (container) => {
    const requests = await container.resolve("installation").listRequests()
    return requests.flatMap((r) => r.photos.map((url) => ({ url, title: `Request ${r.number}`, href: `/requests?id=${r.id}` })))
  },
],
```

When a source fails, no file is shown as unused and deleting is off until it works again. A CMS or a storefront with addresses written into its code cannot be checked: leave `deleteOnlyOwn` on and mind them before you delete.

## Smaller photos in the storefront

With Bunny Optimizer and its Dynamic Image API on in the pull zone:

```tsx
import { bunnyImage, bunnySrcSet } from "@koda-plus/medusa-plugin-bunny/images"

<img src={bunnyImage(url, { width: 640 })} srcSet={bunnySrcSet(url, [320, 640, 1280])} sizes="(min-width: 1024px) 33vw, 100vw" />
```

The file has no imports, so a storefront can also [copy it](https://github.com/Koda-Plus/medusa-integrations/blob/main/packages/medusa-plugin-bunny/src/modules/bunny/lib/images.ts).

## Admin API

Every route is under `/admin/bunny`, behind the admin session and the kit's write guard:

- `GET /admin/bunny`: the setup (mode, missing options, options without secrets). No call to Bunny.
- `GET /admin/bunny/overview?fresh=1`: the counters, the product photos and the traffic.
- `GET /admin/bunny/files?folder=&q=&kind=&state=&sort=&limit=&offset=`: a folder, or a search through the folders below it.
- `PUT /admin/bunny/files?folder=&name=&type=`: one upload, the file is the body.
- `DELETE /admin/bunny/files?key=`: one file, after the checks.
- `GET /admin/bunny/products?state=outside|missing|heavy`, `GET /admin/bunny/products/:id`: products with their photos.
- `POST /admin/bunny/products/:id/move`: copies the photos of a product to Bunny.
- `POST /admin/bunny/products/:id/images` with `{ keys }`: adds files from Bunny to the gallery.
- `POST /admin/bunny/purge` with `{ key }` or `{ folder }`: the CDN reads the files again.
- `GET` and `PUT /bunny/private`: private files, only with a signed link.

## Works with Koda Plus hosts

The plugin answers the koda.integration/1 contract: `GET /admin/bunny/integration` (the manifest), `/integration/summary?entity=product` (one line per product) and `/integration/attention?scope=products` with three counters: `photos_missing`, `photos_heavy` and `photos_outside`. The card `bunny.product` can be embedded as a tab.

## Use it from your code

```ts
import { moveProductPhotos, uploadToBunny } from "@koda-plus/medusa-plugin-bunny/workflows"

const { url } = await uploadToBunny(container, { folder: "documents", name: "manual.pdf", type: "application/pdf", content })
await moveProductPhotos(container, "prod_123")
```

`listBunnyFiles`, `deleteFromBunny`, `purgeBunny`, `loadBunnyOverview`, `listProductPhotos`, `loadProductPhotos` and `addPhotosToProduct` run the same checks as the panel.

## Security and data

- The passwords and the API key are read on the server and never sent to the browser. Bunny's account API answers with zone passwords next to the numbers; the plugin picks the fields it needs and drops the rest. Errors and logs are masked.
- The API key goes only to `api.bunny.net`, the zone's password only to the storage endpoint of its region.
- Moving a photo downloads it from its current address: only `http` and `https`, only public servers (private, loopback and link-local addresses are refused, also after a redirect), only images, with a size limit.
- Every file on the CDN is public to anyone who has its address. The random suffix makes addresses hard to guess, it does not protect them. Do not put private documents there.
- Nothing is written to the database besides the photo addresses of a product you move or add to.

## What this plugin does not do

- No image editing and no conversion: use Bunny Optimizer.
- No Bunny Stream: videos are plain files.
- No creating or changing zones in bunny.net.
- It does not delete the old file after moving a photo.

## Uninstall

Move the photos back or keep the zone: the products hold Bunny's addresses, and they work as long as the files are there. Then put the previous provider back into `medusa-config.ts` and remove the plugin.

## Compatibility

Medusa 2.12 to 2.15, Bunny Storage API and bunny.net Core API as documented at [docs.bunny.net](https://docs.bunny.net).

## Development

```bash
npm install
npm test          # node --test with a fake Bunny, no network
npm run typecheck
npm run build
```

## Commercial support

Built and maintained by [Koda Plus](https://koda.plus), a Medusa agency from Poland. Need a hand with your store's photos? Write to kontakt@koda.plus.

## Trademarks

bunny.net and the bunny.net logo are trademarks of BunnyWay d.o.o., used here only to identify the service this plugin works with. This is an independent integration built on Bunny's public API, not affiliated with or endorsed by BunnyWay.

## License

MIT, see [LICENSE](https://github.com/Koda-Plus/medusa-integrations/blob/main/packages/medusa-plugin-bunny/LICENSE).

## Changelog

### 0.1.0 (unreleased)

The first version: the file provider, files with what uses them, safe deleting, moving product photos, CDN traffic and purge, the product card. Full list in [CHANGELOG.md](https://github.com/Koda-Plus/medusa-integrations/blob/main/packages/medusa-plugin-bunny/CHANGELOG.md).
