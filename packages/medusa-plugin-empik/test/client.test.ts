import { test } from "node:test"
import assert from "node:assert/strict"
import type { WriterKey } from "../src/modules/empik/lib/constants.ts"
import { EmpikApiError, EmpikBlockedError, EmpikClient, isReadRoute, maskSecrets, parseEmpikError, retryAfterMs, seg, writerOfRoute, type FetchLike } from "../src/modules/empik/lib/empik-client.ts"

type Call = { url: string; method: string; headers: Record<string, string>; body?: string | FormData }

function fake(answers: Array<{ status: number; body?: unknown; headers?: Record<string, string> } | Error>) {
  const calls: Call[] = []
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body })
    const a = answers.shift()
    if (!a) throw new Error("no more answers")
    if (a instanceof Error) throw a
    const text = a.body === undefined ? "" : typeof a.body === "string" ? a.body : JSON.stringify(a.body)
    return { ok: a.status >= 200 && a.status < 300, status: a.status, headers: { get: (n: string) => a.headers?.[n.toLowerCase()] ?? null }, text: async () => text }
  }
  return { calls, fetch }
}

const KEY = "empik-secret-key-0001"
function client(f: FetchLike, writers: WriterKey[] = [], sleeps: number[] = [], shopId: string | null = null) {
  return new EmpikClient({ apiKey: KEY, baseUrl: "https://marketplace.empik.com", shopId, timeoutMs: 5000, userAgent: "test-agent", writers, fetch: f, sleep: async (ms) => void sleeps.push(ms) })
}

test("barrier: every write route belongs to one writer, the rest is refused", () => {
  assert.equal(isReadRoute("/api/orders"), true)
  assert.equal(isReadRoute("/api/offers/stock/imports/abc/status"), true)
  assert.equal(isReadRoute("/api/users"), false)
  assert.equal(writerOfRoute("POST", "/api/offers"), "offers")
  assert.equal(writerOfRoute("POST", "/api/offers/stock/imports"), "stock")
  assert.equal(writerOfRoute("POST", "/api/offers/pricing/imports"), "stock")
  assert.equal(writerOfRoute("PUT", "/api/orders/1-A/accept"), "acceptance")
  assert.equal(writerOfRoute("PUT", "/api/orders/1-A/ship"), "orderStatus")
  assert.equal(writerOfRoute("POST", "/api/orders/1-A/documents"), "documents")
  assert.equal(writerOfRoute("PUT", "/api/orders/1-A/refund"), null)
  assert.equal(writerOfRoute("PUT", "/api/orders/../ship"), null)
  assert.equal(writerOfRoute("DELETE", "/api/offers"), null)
})

test("client: the key goes as it is, without Bearer, with the shop when one is set", async () => {
  const f = fake([{ status: 200, body: { shop_id: 1 } }])
  await client(f.fetch, [], [], "2001").read("/api/account")
  assert.equal(f.calls[0].url, "https://marketplace.empik.com/api/account?shop_id=2001")
  assert.equal(f.calls[0].headers.Authorization, KEY)
})

test("client: a route outside the list or a writer not armed never reaches the network", async () => {
  const f = fake([])
  const c = client(f.fetch, ["stock"])
  await assert.rejects(c.read("/api/messages"), EmpikBlockedError)
  await assert.rejects(c.write("offers", "POST", "/api/offers", {}), EmpikBlockedError)
  await assert.rejects(c.write("stock", "POST", "/api/offers", {}), EmpikBlockedError)
  assert.equal(f.calls.length, 0)
})

test("client: ship goes without a body, a file as multipart without our content type", async () => {
  const f = fake([{ status: 204 }, { status: 201, body: { import_id: "x" } }])
  const c = client(f.fetch, ["orderStatus", "stock"])
  assert.equal(await c.write("orderStatus", "PUT", `/api/orders/${seg("1-A")}/ship`), null)
  assert.equal(f.calls[0].body, undefined)
  await c.write("stock", "POST", "/api/offers/stock/imports", new FormData())
  assert.equal(f.calls[1].headers["Content-Type"], undefined)
  assert.ok(f.calls[1].body instanceof FormData)
})

test("client: 429 waits once as long as Empik says, 5xx is retried, 4xx is not", async () => {
  const sleeps: number[] = []
  const f = fake([{ status: 429, headers: { "retry-after": "7" } }, { status: 503 }, { status: 200, body: {} }])
  await client(f.fetch, [], sleeps).read("/api/orders")
  assert.deepEqual(sleeps, [7000, 1000])
  const g = fake([{ status: 400, body: { status: 400, message: "Bad", code: "ORDER_INVALID_STATE" } }])
  await assert.rejects(client(g.fetch, ["acceptance"]).write("acceptance", "PUT", "/api/orders/1-A/accept", {}), (e: unknown) => e instanceof EmpikApiError && e.code === "ORDER_INVALID_STATE" && !e.transient)
  assert.equal(g.calls.length, 1)
})

test("client: an invoice upload whose answer was lost is never repeated blindly", async () => {
  const f = fake([new Error("socket hang up")])
  await assert.rejects(client(f.fetch, ["documents"]).write("documents", "POST", "/api/orders/1-A/documents", new FormData()), (e: unknown) => e instanceof EmpikApiError && e.outcomeUnknown)
  assert.equal(f.calls.length, 1)
})

test("errors: messages are read from every shape, the key is masked, segments stay segments", async () => {
  assert.equal(parseEmpikError(400, '{"errors":[{"field":"price","message":"missing"}]}').message, "price: missing")
  assert.equal(parseEmpikError(502, "<html>").message, "HTTP 502")
  assert.equal(maskSecrets(`key ${KEY}`, [KEY]).includes(KEY), false)
  assert.equal(seg("a/b"), "a%2Fb")
  assert.throws(() => seg(".."))
  assert.equal(retryAfterMs("999999"), 120_000)
  const f = fake([{ status: 401, body: { message: `Unknown key ${KEY}` } }])
  await assert.rejects(client(f.fetch).read("/api/account"), (e: unknown) => e instanceof Error && !e.message.includes(KEY))
})
