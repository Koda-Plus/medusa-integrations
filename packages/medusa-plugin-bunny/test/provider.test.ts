import { after, beforeEach, test } from "node:test"
import assert from "node:assert/strict"
import BunnyFileProviderService from "../src/providers/bunny/service.ts"
import { providerActive } from "../src/modules/bunny/lib/provider-mark.ts"
import { readPrivateLink } from "../src/modules/bunny/lib/signing.ts"
import { CDN, FakeBunny, OPTIONS, PASSWORD, logger, restoreFetch, use } from "./harness.ts"

after(restoreFetch)

const seen: string[] = []
class Old {
  constructor(container: Record<string, unknown>, options: Record<string, unknown>) {
    seen.push(`new ${Object.keys(container).join()} ${JSON.stringify(options)}`)
  }
  async upload(f: { filename: string }) {
    seen.push(`upload ${f.filename}`)
    return { key: `old-${f.filename}`, url: `https://old.example.com/${f.filename}` }
  }
  async delete(files: Array<{ fileKey: string }>) {
    seen.push(`delete ${files.map((f) => f.fileKey).join()}`)
  }
  async getPresignedDownloadUrl(f: { fileKey: string }) {
    return `https://old.example.com/${f.fileKey}?signed`
  }
  async getPresignedUploadUrl(f: { filename: string }) {
    return { url: "/admin/uploads", key: f.filename }
  }
}
const fallback = { resolve: { services: [Old] } as never, options: { bucket: "b" } }
const provider = (more: object = {}) => new BunnyFileProviderService({ logger } as never, { ...OPTIONS, ...more })
const base64 = (text: string) => Buffer.from(text).toString("base64")

let fake: FakeBunny
beforeEach(() => {
  fake = use(new FakeBunny())
  seen.length = 0
})

test("a public file goes to the store's folder by its kind, with a new name and a CDN address", async () => {
  const p = provider()
  const photo = await p.upload({ filename: "Plecak Szary.JPG", mimeType: "image/jpeg", content: base64("picture"), access: "public" })
  assert.match(photo.key, /^bunny:clients\/shop\/images\/plecak-szary-[0-9a-f]{8}\.jpg$/)
  assert.equal(photo.url, `${CDN}/${photo.key.slice(6)}`)
  assert.equal(fake.files.get(photo.key.slice(6))?.content.toString(), "picture")
  const pdf = await p.upload({ filename: "manual.pdf", mimeType: "application/pdf", content: base64("pdf"), access: "public" })
  assert.match(pdf.key, /\/documents\/manual-/)
  assert.equal((await p.getAsBuffer({ fileKey: photo.key })).toString(), "picture")
  assert.equal(await p.getPresignedDownloadUrl({ fileKey: photo.key }), photo.url)
  assert.ok(providerActive())
})

test("a private file never lands on the public CDN", async () => {
  const export_ = { filename: "orders.csv", mimeType: "text/csv", content: "id;email\n1;a@example.com" }
  /* Neither a private zone nor a fallback: refused, and nothing was sent. */
  await assert.rejects(provider().upload({ ...export_, access: "private" }), /privateZone or fallback/)
  await assert.rejects(provider().upload(export_), /privateZone or fallback/)
  await assert.rejects(provider().getPresignedUploadUrl({ filename: "import.csv" }), /privateZone or fallback/)
  assert.equal(fake.calls.length, 0)
  /* The fallback takes it. */
  const p = provider({ fallback })
  assert.equal((await p.upload({ ...export_, access: "private" })).key, "old-orders.csv")
  assert.deepEqual(await p.getPresignedUploadUrl({ filename: "import.csv" }), { url: "/admin/uploads", key: "import.csv" })
  assert.equal(fake.calls.length, 0)
  assert.equal(seen[0], 'new logger {"bucket":"b"}')
})

test("a private zone: signed links instead of an address", async () => {
  const zone = { storageZone: "shop-test", storagePassword: PASSWORD }
  const p = provider({ privateZone: zone, backendUrl: "https://api.example.com" })
  const r = await p.upload({ filename: "orders.csv", mimeType: "text/csv", content: "id;email\n1;a@example.com", access: "private" })
  assert.match(r.key, /^bunny-private:private\/orders-[0-9a-f]{32}\.csv$/)
  const link = new URL(r.url)
  assert.equal(link.origin, "https://api.example.com")
  assert.equal(readPrivateLink(PASSWORD, "get", Object.fromEntries(link.searchParams)), r.key.slice(14))
  assert.ok(!r.url.includes(PASSWORD) && !r.url.includes("b-cdn.net"))
  assert.match((await p.getAsBuffer({ fileKey: r.key })).toString(), /a@example\.com/)
  const up = await p.getPresignedUploadUrl({ filename: "import.csv" })
  assert.equal(readPrivateLink(PASSWORD, "put", Object.fromEntries(new URL(up.url).searchParams)), up.key.slice(14))
  /* Without the backend's address there is no link to give. */
  await assert.rejects(provider({ privateZone: zone }).upload({ filename: "a.csv", mimeType: "text/csv", content: "a", access: "private" }), /backendUrl/)
})

test("deleting: one file at a time, never a folder, older files with the fallback", async () => {
  fake = use(new FakeBunny({ "clients/shop/images/a-12345678.webp": 10, "clients/shop/images/b-12345678.webp": 10, "clients/other/images/c-12345678.webp": 10 }))
  const p = provider({ fallback })
  await p.delete([{ fileKey: "bunny:clients/shop/images/a-12345678.webp" }, { fileKey: "old-1.png" }])
  assert.deepEqual(fake.keys(), ["clients/other/images/c-12345678.webp", "clients/shop/images/b-12345678.webp"])
  assert.equal(seen.at(-1), "delete old-1.png")
  await assert.rejects(p.delete({ fileKey: "bunny:clients/shop/images" }), /folder/)
  await assert.rejects(p.delete({ fileKey: "bunny:clients/other/images/c-12345678.webp" }), /outside/)
  await p.delete({ fileKey: "bunny:clients/shop/images/gone-12345678.webp" })
  assert.equal(fake.keys().length, 2)
})

test("a stream arrives whole and its address is known at once", async () => {
  const p = provider()
  const s = await p.getUploadStream({ filename: "feed.csv", mimeType: "text/csv", access: "public" })
  s.writeStream.write("a;b\n")
  s.writeStream.end("1;2\n")
  const done = await s.promise
  assert.deepEqual(done, { url: s.url, key: s.fileKey })
  assert.equal(fake.files.get(s.fileKey.slice(6))?.content.toString(), "a;b\n1;2\n")
  const chunks: Buffer[] = []
  for await (const c of await p.getDownloadStream({ fileKey: s.fileKey })) chunks.push(Buffer.from(c))
  assert.equal(Buffer.concat(chunks).toString(), "a;b\n1;2\n")
})

test("not connected: everything goes to the fallback, without one the upload explains itself", async () => {
  const p = new BunnyFileProviderService({ logger } as never, { fallback } as never)
  assert.equal((await p.upload({ filename: "a.png", mimeType: "image/png", content: "", access: "public" })).key, "old-a.png")
  assert.ok(!providerActive())
  await assert.rejects(new BunnyFileProviderService({ logger } as never, {}).upload({ filename: "a.png", mimeType: "image/png", content: "", access: "public" }), /not connected/)
  await assert.rejects(provider().upload({ filename: "page.html", mimeType: "text/html", content: base64("<b>"), access: "public" }), /scripts/)
  await assert.rejects(provider({ storagePassword: "wrong-password" }).upload({ filename: "a.png", mimeType: "image/png", content: base64("x"), access: "public" }), /refused/)
})
