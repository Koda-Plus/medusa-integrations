import { after, test } from "node:test"
import assert from "node:assert/strict"
import { deleteFromBunny, listBunnyFiles, purgeBunny, uploadToBunny } from "../src/workflows/bunny/files.ts"
import { addPhotosToProduct, listProductPhotos, loadBunnyOverview, loadProductPhotos, moveProductPhotos } from "../src/workflows/bunny/photos.ts"
import { container, product, restoreFetch } from "./harness.ts"

after(restoreFetch)

const PRODUCTS = Array.from({ length: 12 }, (_, i) => product(`prod_${i}`, `Product ${i}`, [`https://cdn.example.com/p${i}-a.webp`, `https://cdn.example.com/p${i}-b.webp`]))
const before = JSON.stringify(PRODUCTS)

test("demo: the store's own photos, no request to anyone, no change in the products", async () => {
  globalThis.fetch = (async () => {
    throw new Error("the demo sent a request")
  }) as typeof fetch
  const s = container({ demo: true }, { product: PRODUCTS })
  const o = await loadBunnyOverview(s)
  assert.equal(o.photos.photos, 24)
  assert.equal(o.photos.productsOutside, 2)
  assert.equal(o.photos.missing, 1)
  assert.ok(o.files.unused >= 5)
  assert.equal(o.account?.traffic?.days.length, 30)

  const images = await listBunnyFiles(s, { folder: "images" })
  const photo = images.files.find((f) => f.uses.length)
  assert.ok(photo?.thumb?.startsWith("https://cdn.example.com/"))
  /* "Open" leads to a picture that exists, never to the sample address. */
  for (const f of images.files) assert.ok(f.open === null || f.open.startsWith("https://cdn.example.com/"))

  const [outside] = (await listProductPhotos(s, { state: "outside" })).products
  const moved = await moveProductPhotos(s, outside.id)
  assert.equal(moved.demo, true)
  assert.equal(moved.moved, 2)
  assert.equal(moved.product.counts.outside, 0)
  assert.equal((await loadBunnyOverview(s)).photos.productsOutside, 1)

  const up = await uploadToBunny(s, { folder: "images", name: "mine.png", type: "image/png", content: Buffer.from("content of a visitor") })
  assert.equal(up.demo, true)
  assert.equal((await addPhotosToProduct(s, "prod_1", [up.key])).product.counts.photos, 3)
  await assert.rejects(deleteFromBunny(s, up.key), { code: "in_use" })
  const free = (await listBunnyFiles(s, { state: "unused" })).files[0]
  assert.equal((await deleteFromBunny(s, free.key)).deleted, true)
  assert.ok(!(await listBunnyFiles(s, { state: "unused" })).files.some((f) => f.key === free.key))
  assert.equal((await purgeBunny(s, { folder: "" })).demo, true)
  assert.equal(JSON.stringify(PRODUCTS), before)
  assert.equal((await loadProductPhotos(s, "prod_1")).counts.photos, 3)
})

test("demo: half an hour after the last change it starts over", async () => {
  const s = container({ demo: true }, { product: PRODUCTS })
  const [outside] = (await listProductPhotos(s, { state: "outside" })).products
  await moveProductPhotos(s, outside.id)
  await uploadToBunny(s, { name: "mine.png", content: Buffer.from("x") })
  const { files } = (await loadBunnyOverview(s, true)).files
  const now = Date.now
  Date.now = () => now() + 31 * 60_000
  try {
    const o = await loadBunnyOverview(s, true)
    assert.equal(o.photos.productsOutside, 2)
    assert.equal(o.files.files, files - 3)
  } finally {
    Date.now = now
  }
})

test("demo: it stays small whatever visitors upload", async () => {
  const s = container({ demo: true }, { product: PRODUCTS })
  const n = (await loadBunnyOverview(s)).files.files
  for (let i = 0; i < 60; i += 1) await uploadToBunny(s, { name: `f${i}.png`, content: Buffer.from("x") })
  assert.equal((await loadBunnyOverview(s)).files.files, n + 40)
})
