import { test } from "node:test"
import assert from "node:assert/strict"
import { decodeContent } from "../src/modules/bunny/lib/content.ts"
import { assertPublicHost } from "../src/modules/bunny/lib/download.ts"
import { bunnyImage, bunnySrcSet } from "../src/modules/bunny/lib/images.ts"
import { isOwn, newName, repairName, slug } from "../src/modules/bunny/lib/names.ts"
import { missingOptions, privateMode, resolveOptions } from "../src/modules/bunny/lib/options.ts"
import { checkedKey, keyFromUrl, keyIn, keysInText, publicUrl, relativeOf } from "../src/modules/bunny/lib/paths.ts"
import { privateLink, readPrivateLink } from "../src/modules/bunny/lib/signing.ts"
import { pickPullZone, pullZoneOf, trafficOf } from "../src/modules/bunny/lib/account.ts"
import { CDN, OPTIONS } from "./harness.ts"

const root = { folder: "clients/shop" }

test("the folder border: nothing leaves the store's folder", () => {
  assert.equal(keyIn(root, "images/a.webp"), "clients/shop/images/a.webp")
  assert.equal(keyIn(root, ""), "clients/shop")
  assert.equal(keyIn(root, "/images//a.webp"), "clients/shop/images/a.webp")
  for (const bad of ["../a", "images/../../b", "./a", "a\\..\\b", "a?b", "a#b", "a%2e%2e", " a", "a\u0000b"]) assert.throws(() => keyIn(root, bad), /not allowed/, bad)
  for (const bad of ["clients/other/a.webp", "clients/shop", "clients/shop/", "clients/shopping/a.webp", "", "clients/shop/../other/a.webp"]) assert.throws(() => checkedKey(root, bad), undefined, bad)
  assert.equal(checkedKey(root, "clients/shop/a.webp"), "clients/shop/a.webp")
  assert.equal(relativeOf({ folder: "" }, "images/a.webp"), "images/a.webp")
})

test("addresses: encoding, aliases, Optimizer queries, own path of the CDN", () => {
  const o = { cdnUrl: `${CDN}`, cdnAliases: ["https://media.example.com/files"] }
  const key = "clients/shop/images/zdjęcie 1.webp"
  assert.equal(publicUrl(o, key), `${CDN}/clients/shop/images/zdj%C4%99cie%201.webp`)
  assert.equal(keyFromUrl(o, publicUrl(o, key)), key)
  assert.equal(keyFromUrl(o, `${publicUrl(o, key)}?width=200`), key)
  assert.equal(keyFromUrl(o, "https://media.example.com/files/a/b.png"), "a/b.png")
  assert.equal(keyFromUrl(o, "https://shop-test.b-cdn.net.evil.example/a.png"), null)
  assert.equal(keyFromUrl(o, null), null)
  assert.deepEqual(keysInText(o, `<img src="${CDN}/a/b.png"> and [pdf](${CDN}/c.pdf) {"x":"${CDN}/d.webp?width=1"}`), ["a/b.png", "c.pdf", "d.webp"])
})

test("names: readable, with a suffix, marked as own", () => {
  assert.equal(slug("Żółta Łódź 40'"), "zolta-lodz-40")
  assert.match(newName("Zdjęcie Główne.JPG"), /^zdjecie-glowne-[0-9a-f]{8}\.jpg$/)
  assert.match(newName("C:\\files\\export.csv", true), /^export-[0-9a-f]{32}\.csv$/)
  assert.match(newName("???"), /^file-[0-9a-f]{8}$/)
  assert.equal(repairName(Buffer.from("zdjęcie.jpg", "utf8").toString("latin1")), "zdjęcie.jpg")
  assert.equal(repairName("café.jpg"), "café.jpg")
  assert.ok(isOwn(newName("a.png")) && isOwn(newName("a.png", true)))
  assert.ok(!isOwn("photo-2024.png") && !isOwn("IMG_1234.jpg"))
})

test("content of a file from Medusa: base64, plain text and the older binary string", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xe9])
  assert.deepEqual(decodeContent(png.toString("base64")), png)
  assert.deepEqual(decodeContent(png.toString("latin1")), png)
  assert.equal(decodeContent("id;name\n1;Café łódź").toString("utf8"), "id;name\n1;Café łódź")
  assert.equal(decodeContent("id;name\n1;Café").toString("utf8"), "id;name\n1;Café")
})

test("options: from the config, from variables, and what is missing", () => {
  const env = { BUNNY_STORAGE_ZONE: "z", BUNNY_STORAGE_PASSWORD: "p", BUNNY_CDN_URL: "https://z.b-cdn.net/", MEDUSA_BACKEND_URL: "https://api.example.com" }
  const o = resolveOptions({}, env)
  assert.deepEqual(missingOptions(o), [])
  assert.equal(o.cdnUrl, "https://z.b-cdn.net")
  assert.equal(o.endpoint, "https://storage.bunnycdn.com")
  assert.equal(o.allowDelete, false)
  assert.equal(resolveOptions({}, { ...env, NODE_ENV: "production" }).allowDelete, true)
  assert.deepEqual(missingOptions(resolveOptions({}, {})), ["storageZone", "storagePassword", "cdnUrl"])
  assert.deepEqual(missingOptions(resolveOptions({ ...OPTIONS, region: "mars" }, {})), ["region"])
  assert.equal(resolveOptions({ ...OPTIONS, region: "ny" }, {}).endpoint, "https://ny.storage.bunnycdn.com")
  /* An address with credentials or plain http is not taken. */
  assert.deepEqual(missingOptions(resolveOptions({ ...OPTIONS, cdnUrl: "http://z.b-cdn.net" }, {})), ["cdnUrl"])
  assert.deepEqual(missingOptions(resolveOptions({ demo: true }, {})), [])
  assert.equal(resolveOptions({ demo: "false" }, {}).demo, false)
  assert.equal(privateMode(resolveOptions(OPTIONS, {})), "off")
  assert.equal(privateMode(resolveOptions({ ...OPTIONS, fallback: { resolve: "x" } }, {})), "fallback")
  assert.equal(privateMode(resolveOptions({ ...OPTIONS, privateZone: { storageZone: "p", storagePassword: "q" }, fallback: { resolve: "x" } }, {})), "zone")
})

test("private links: one file, one action, a short time", () => {
  const now = Date.parse("2026-05-04T10:00:00Z")
  const link = new URL(privateLink("https://api.example.com", "pw", "get", "private/orders.csv", 900, now))
  const q = Object.fromEntries(link.searchParams)
  assert.equal(link.pathname, "/bunny/private")
  assert.equal(readPrivateLink("pw", "get", q, now), "private/orders.csv")
  assert.equal(readPrivateLink("pw", "put", q, now), null)
  assert.equal(readPrivateLink("other", "get", q, now), null)
  assert.equal(readPrivateLink("pw", "get", { ...q, key: "private/other.csv" }, now), null)
  assert.equal(readPrivateLink("pw", "get", { ...q, expires: String(Number(q.expires) + 999) }, now), null)
  assert.equal(readPrivateLink("pw", "get", q, now + 901_000), null)
  assert.equal(readPrivateLink("pw", "get", {}, now), null)
  assert.ok(!link.href.includes("pw"))
})

test("downloads: only public servers", async () => {
  for (const bad of ["http://127.0.0.1/a.jpg", "http://10.1.2.3/a.jpg", "http://169.254.169.254/latest/meta-data", "http://192.168.0.4/", "http://172.20.0.1/", "http://[::1]/a", "http://[fd00::1]/a", "http://[::ffff:10.0.0.1]/a", "http://100.64.1.1/", "ftp://example.com/a.jpg", "https://user:pw@example.com/a.jpg"]) {
    await assert.rejects(assertPublicHost(new URL(bad)), undefined, bad)
  }
  await assertPublicHost(new URL("https://93.184.215.14/a.jpg"))
})

test("account answers: only the picked fields, days in order, the zone that serves the address", () => {
  const p = pullZoneOf({ Id: 3, Name: "x", ZoneSecurityKey: "SECRET", Hostnames: [{ Value: "A.b-cdn.net" }], OptimizerEnabled: true, OptimizerEnableManipulationEngine: false })
  assert.ok(!JSON.stringify(p).includes("SECRET"))
  assert.equal(p.optimizer, false)
  assert.deepEqual(trafficOf({ BandwidthUsedChart: { "2026-05-02T00:00:00Z": 2, "2026-05-01T00:00:00Z": 1 }, RequestsServedChart: null }).days, [
    { day: "2026-05-01", bytes: 1, requests: 0 },
    { day: "2026-05-02", bytes: 2, requests: 0 },
  ])
  const zone = { id: 1, bytes: 0, files: 0, pullZones: [{ ...p, id: 1, hostnames: ["a.b-cdn.net"] }, { ...p, id: 2, hostnames: ["b.b-cdn.net", "cdn.example.com"] }] }
  assert.equal(pickPullZone(zone, { pullZoneId: null, cdnUrl: "https://cdn.example.com", cdnAliases: [] })?.id, 2)
  assert.equal(pickPullZone(zone, { pullZoneId: 1, cdnUrl: "https://cdn.example.com", cdnAliases: [] })?.id, 1)
  assert.equal(pickPullZone(zone, { pullZoneId: null, cdnUrl: "https://else.example.com", cdnAliases: [] }), null)
})

test("sized photos keep the address and its own query", () => {
  assert.equal(bunnyImage(`${CDN}/a.webp?v=2#x`, { width: 320.4, quality: 200, aspectRatio: "1:1" }), `${CDN}/a.webp?v=2&width=320&quality=100&aspect_ratio=1%3A1#x`)
  assert.equal(bunnyImage(`${CDN}/a.webp`), `${CDN}/a.webp`)
  assert.equal(bunnySrcSet(`${CDN}/a.webp`, [320, 640]), `${CDN}/a.webp?width=320 320w, ${CDN}/a.webp?width=640 640w`)
})
