import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import middlewares from "../src/api/middlewares.ts"
import { bunnyIntegration } from "../src/workflows/bunny/integration.ts"
import { FakeBunny, OPTIONS, container, file, product, restoreFetch, use } from "./harness.ts"
import { conformance } from "./kit-conformance.ts"
import { makeContext } from "../src/modules/bunny/lib/kit-routes.ts"

let fake: FakeBunny
before(() => {
  fake = use(new FakeBunny({ "clients/shop/images/a-11111111.webp": 100, "clients/shop/images/big-22222222.webp": 3_000_000 }))
})
after(restoreFetch)

const scope = container(OPTIONS, {
  product: [
    product("prod_ok", "OK", [file("images/a-11111111.webp")]),
    product("prod_heavy", "Heavy", [file("images/big-22222222.webp")]),
    product("prod_gone", "Gone", [file("images/gone-33333333.webp")]),
    product("prod_out", "Outside", ["https://old.example.com/1.jpg", file("images/a-11111111.webp")]),
    product("prod_none", "None", []),
  ],
})

conformance({ routes: bunnyIntegration, scope: scope as never, entity: "product", knownIds: ["prod_ok", "prod_heavy", "prod_gone", "prod_out", "prod_none"], writes: () => fake.calls.filter((c) => c.method !== "GET") } as never)

const ctx = (s: unknown, lang: "en" | "pl" = "en") => makeContext({ scope: s as never, lang, actorId: "user_test", actorType: "user" })

test("a product's line: the worst thing first", async () => {
  const s = await bunnyIntegration.build.summaries(ctx(scope, "pl"), "product", ["prod_ok", "prod_heavy", "prod_gone", "prod_out", "prod_none"])
  assert.deepEqual(s.map((x) => [x.state, x.title.fallback]), [
    ["ok", "Wszystkie zdjęcia na Bunny"],
    ["attention", "1 ciężkie zdjęcie"],
    ["failed", "1 zdjęcia nie ma już na Bunny"],
    ["active", "1 zdjęcie poza Bunny"],
    ["none", "Bez zdjęć"],
  ])
})

test("board counters link to the filtered page; without a setup they stay quiet", async () => {
  const a = await bunnyIntegration.build.attention(ctx(scope), ["products"])
  assert.deepEqual(a.items.map((c) => [c.key, c.count, c.link.href]), [
    ["photos_missing", 1, "/bunny?photos=missing"],
    ["photos_heavy", 1, "/bunny?photos=heavy"],
    ["photos_outside", 1, "/bunny?photos=outside"],
  ])
  const off = container({}, {})
  assert.deepEqual((await bunnyIntegration.build.attention(ctx(off), ["products"])).items, [])
  assert.equal((await bunnyIntegration.build.manifest(ctx(off))).mode, "off")
})

test("the write guard stands in front of every admin route", () => {
  const routes = (middlewares as unknown as { routes: Array<{ matcher: string; middlewares?: unknown[]; bodyParser?: unknown }> }).routes
  assert.equal(routes[0].matcher, "/admin/bunny*")
  assert.equal(routes[0].middlewares?.length, 1)
  assert.deepEqual(routes.filter((r) => r.bodyParser === false).map((r) => r.matcher), ["/admin/bunny/files", "/bunny/private"])
})
