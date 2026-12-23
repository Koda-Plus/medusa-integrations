import { after, beforeEach, test } from "node:test"
import assert from "node:assert/strict"
import { deleteFromBunny, listBunnyFiles, purgeBunny, uploadToBunny } from "../src/workflows/bunny/files.ts"
import { listProductPhotos, loadBunnyOverview, loadProductPhotos } from "../src/workflows/bunny/photos.ts"
import { buildStatus } from "../src/api/admin/bunny/helpers.ts"
import { API_KEY, CDN, FakeBunny, OPTIONS, PASSWORD, container, file, logs, product, restoreFetch, use } from "./harness.ts"

after(restoreFetch)

const PRODUCTS = [
  product("prod_1", "Grey backpack", [file("images/bag-11111111.webp"), file("images/bag-2-22222222.webp")]),
  product("prod_2", "Mug", ["https://old.example.com/mug.jpg", file("images/gone-33333333.webp")], { description: `Manual: ${file("documents/mug-44444444.pdf")}` }),
  product("prod_3", "Poster", ["https://pim.example.com/poster.jpg"], { variants: [{ id: "variant_1", title: "A2", thumbnail: file("images/poster-a2-55555555.webp"), metadata: { sheet: file("documents/sheet-66666666.pdf") } }] }),
]
const FILES = {
  "clients/shop/images/bag-11111111.webp": 2_000_000,
  "clients/shop/images/bag-2-22222222.webp": 50_000,
  "clients/shop/images/poster-a2-55555555.webp": 60_000,
  "clients/shop/images/unused-77777777.webp": 70_000,
  "clients/shop/images/from-partner.webp": 80_000,
  "clients/shop/documents/mug-44444444.pdf": 1000,
  "clients/shop/documents/sheet-66666666.pdf": 1000,
  "clients/other/secret-88888888.pdf": 1000,
}
const shop = (more: object = {}, data: object = {}) => container({ ...OPTIONS, ...more }, { product: PRODUCTS, ...data })

let fake: FakeBunny
beforeEach(() => {
  fake = use(new FakeBunny(FILES))
  logs.length = 0
})

test("a folder: only the store's own, with what uses each file", async () => {
  const top = await listBunnyFiles(shop())
  assert.deepEqual(top.folders, [{ name: "documents", path: "documents" }, { name: "images", path: "images" }])
  /* The top folder holds only folders, so it opens with the files under them. */
  assert.equal(top.count, 7)
  assert.equal((await listBunnyFiles(shop(), { folder: "documents" })).count, 2)
  assert.deepEqual({ ...top.totals }, { files: 7, bytes: 2_262_000, images: 5, documents: 2, unused: 2, heavy: 1, complete: true })
  const images = await listBunnyFiles(shop(), { folder: "images", sort: "name" })
  assert.deepEqual(images.files.map((f) => [f.name, f.uses.map((u) => `${u.kind}:${u.place}`).join(), f.heavy, f.own]), [
    ["bag-2-22222222.webp", "product:gallery", false, true],
    ["bag-11111111.webp", "product:gallery,product:thumbnail", true, true],
    ["from-partner.webp", "", false, false],
    ["poster-a2-55555555.webp", "variant:thumbnail", false, true],
    ["unused-77777777.webp", "", false, true],
  ])
  assert.equal(images.files[0].changedAt, "2026-05-04T10:20:30.123Z")
  await assert.rejects(listBunnyFiles(shop(), { folder: "../other" }), /not allowed/)
  assert.ok(fake.calls.every((c) => c.url.includes("/shop-test/clients/shop")))
})

test("search and filters go through the folders below, also by the product's name", async () => {
  const s = shop()
  assert.deepEqual((await listBunnyFiles(s, { q: "backpack" })).files.map((f) => f.name).sort(), ["bag-11111111.webp", "bag-2-22222222.webp"])
  assert.deepEqual((await listBunnyFiles(s, { state: "unused", sort: "name" })).files.map((f) => f.name), ["from-partner.webp", "unused-77777777.webp"])
  assert.deepEqual((await listBunnyFiles(s, { kind: "document", sort: "name" })).files.map((f) => f.uses[0]?.place), ["text", "text"])
  assert.equal((await listBunnyFiles(s, { state: "heavy" })).count, 1)
  const page = await listBunnyFiles(s, { state: "used", sort: "name", limit: 2, offset: 2 })
  assert.equal(page.count, 5)
  assert.equal(page.files.length, 2)
  assert.ok(fake.mostLists <= 3)
})

test("upload: a new name, the checksum, and only the kinds of files the panel takes", async () => {
  const s = shop()
  await listBunnyFiles(s, { folder: "images" })
  const r = await uploadToBunny(s, { folder: "images", name: "Nowe zdjęcie.PNG", type: "image/png", content: Buffer.from("x") })
  assert.match(r.key, /^clients\/shop\/images\/nowe-zdjecie-[0-9a-f]{8}\.png$/)
  assert.ok((await listBunnyFiles(s, { folder: "images" })).files.some((f) => f.key === r.key), "the list shows the new file at once")
  await assert.rejects(uploadToBunny(s, { name: "a.html", content: Buffer.from("x") }), { code: "invalid_type" })
  await assert.rejects(uploadToBunny(s, { name: "a.png", content: Buffer.alloc(0) }), { code: "empty" })
  await assert.rejects(uploadToBunny(shop({ maxUploadMb: 1 }), { name: "a.png", content: Buffer.alloc(1024 * 1024 + 1) }), { code: "too_large" })
  await assert.rejects(uploadToBunny(s, { folder: "../../other", name: "a.png", content: Buffer.from("x") }), { code: "invalid_path" })
})

test("the top folder shows everything, and an upload there goes to the folder of its kind", async () => {
  const s = shop()
  assert.match((await uploadToBunny(s, { name: "Manual.pdf", content: Buffer.from("x") })).key, /^clients\/shop\/documents\/manual-/)
  fake.files.set("clients/shop/loose-12345678.webp", { content: Buffer.from("x"), type: "image/webp" })
  const top = await listBunnyFiles(s, { fresh: true })
  assert.equal(top.count, 9)
  assert.equal(top.folders.length, 2)
})

test("delete: only an own file that nothing uses", async () => {
  const key = (path: string) => `clients/shop/${path}`
  const s = shop({ apiKey: API_KEY })
  await assert.rejects(deleteFromBunny(s, key("images/bag-2-22222222.webp")), { code: "in_use", message: /Grey backpack/ })
  await assert.rejects(deleteFromBunny(s, key("documents/sheet-66666666.pdf")), { code: "in_use" })
  await assert.rejects(deleteFromBunny(s, key("images/from-partner.webp")), { code: "foreign_file" })
  await assert.rejects(deleteFromBunny(s, "clients/other/secret-88888888.pdf"), { code: "outside_folder" })
  await assert.rejects(deleteFromBunny(s, key("images")), { code: "foreign_file" })
  await assert.rejects(deleteFromBunny(shop({ deleteOnlyOwn: false }), key("images")), { code: "is_folder" })
  await assert.rejects(deleteFromBunny(shop({ allowDelete: false }), key("images/unused-77777777.webp")), { code: "delete_off" })
  await assert.rejects(deleteFromBunny(shop({}, { order_line_item: [{ id: "ordli_1", thumbnail: file("images/unused-77777777.webp") }] }), key("images/unused-77777777.webp")), { code: "in_orders" })
  assert.equal(fake.count("DELETE"), 0)
  assert.equal(fake.files.size, 8)
  assert.deepEqual(await deleteFromBunny(s, key("images/unused-77777777.webp")), { deleted: true, purged: true })
  assert.equal(fake.files.size, 7)
  assert.ok(fake.calls.at(-1)?.url.includes(encodeURIComponent(file("images/unused-77777777.webp"))))
  assert.deepEqual(await deleteFromBunny(s, key("images/unused-77777777.webp")), { deleted: false, purged: true })
})

test("the store's own usage sources: they protect files, and a failing one stops deleting", async () => {
  const url = file("images/unused-77777777.webp")
  const known = shop({ usageSources: [async () => [{ url, title: "Request 12", href: "/requests?id=12" }]] })
  await assert.rejects(deleteFromBunny(known, "clients/shop/images/unused-77777777.webp"), { code: "in_use", message: /Request 12/ })
  const broken = shop({ usageSources: [async () => Promise.reject(new Error(`db down ${PASSWORD}`))] })
  await assert.rejects(deleteFromBunny(broken, "clients/shop/images/unused-77777777.webp"), { code: "usage_unknown" })
  assert.equal((await listBunnyFiles(broken)).totals.unused, 0)
  assert.ok(logs.some((l) => l.includes("db down ***")))
})

test("overview: where the product photos live, and the traffic with an API key", async () => {
  const s = shop({ apiKey: API_KEY, leaveHosts: ["pim.example.com"] })
  const o = await loadBunnyOverview(s)
  assert.deepEqual(o.photos, { photos: 5, onBunny: 3, outside: 1, heavy: 1, missing: 1, productsOutside: 1, productsMissing: 1, hosts: [{ host: "old.example.com", photos: 1 }] })
  assert.equal(o.account?.traffic?.hitRate, 91.5)
  assert.equal(o.account?.monthCharges, 0.84)
  assert.ok(fake.calls.some((c) => c.url.includes("/statistics") && c.url.includes("pullZone=9")))
  assert.ok(!JSON.stringify(o).includes("SECRET"))
  /* The Optimizer is on in the pull zone, so the list loads small pictures. */
  assert.match((await listBunnyFiles(s, { folder: "images" })).files[0].thumb ?? "", /width=240$/)
  /* The account key goes only to the API, the password only to the storage. */
  assert.ok(fake.calls.every((c) => (c.url.includes("api.bunny.net") ? c.key === API_KEY : c.key === PASSWORD)))
})

test("the panel works without the API key and when the key has no rights", async () => {
  assert.equal((await loadBunnyOverview(shop())).account, null)
  await assert.rejects(purgeBunny(shop(), { folder: "" }), { code: "forbidden" })
  fake.account = false
  const o = await loadBunnyOverview(shop({ apiKey: API_KEY }))
  assert.equal(o.account?.traffic, null)
  assert.equal(o.account?.error?.code, "forbidden")
  assert.equal(o.files.files, 7)
})

test("purge: one file or the store's folder, never the whole zone", async () => {
  const s = shop({ apiKey: API_KEY })
  assert.equal((await purgeBunny(s, { key: "clients/shop/images/bag-11111111.webp" })).url, file("images/bag-11111111.webp"))
  assert.equal((await purgeBunny(s, { folder: "images" })).url, `${CDN}/clients/shop/images/*`)
  assert.equal((await purgeBunny(s, {})).url, `${CDN}/clients/shop/*`)
  await assert.rejects(purgeBunny(s, { key: "clients/other/secret-88888888.pdf" }), { code: "outside_folder" })
})

test("product photos: place, weight, and a photo that is gone", async () => {
  const s = shop()
  const mug = await loadProductPhotos(s, "prod_2")
  assert.deepEqual(mug.photos.map((p) => [p.place, p.missing]), [["outside", false], ["bunny", true]])
  assert.deepEqual((await listProductPhotos(s, { state: "missing" })).products.map((p) => p.id), ["prod_2"])
  assert.deepEqual((await listProductPhotos(s, { state: "outside" })).products.map((p) => p.id), ["prod_2", "prod_3"])
  await assert.rejects(loadProductPhotos(s, "prod_x"), { code: "not_found" })
})

test("the status names what is missing and never carries a secret", () => {
  const off = buildStatus(container({}, {}))
  assert.equal(off.mode, "unconfigured")
  assert.ok(off.missing.includes("storagePassword"))
  const on = buildStatus(shop({ apiKey: API_KEY, privateZone: { storageZone: "p", storagePassword: "private-zone-password" } }))
  assert.equal(on.mode, "live")
  assert.equal(on.options.privateFiles, "zone")
  for (const secret of [PASSWORD, API_KEY, "private-zone-password"]) assert.ok(!JSON.stringify(on).includes(secret))
})

test("Bunny down or refusing: a plain sentence, no password in it", async () => {
  await assert.rejects(listBunnyFiles(shop({ storagePassword: "wrong-password-here" })), (e: Error) => /refused/.test(e.message) && !e.message.includes("wrong-password-here"))
  globalThis.fetch = (async () => {
    throw new Error("socket")
  }) as typeof fetch
  await assert.rejects(listBunnyFiles(shop()), { code: "unreachable" })
})
