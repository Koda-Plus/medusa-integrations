import { test } from "node:test"
import assert from "node:assert/strict"
import { connectionGaps, resolveOptions } from "../src/modules/empik/lib/options.ts"

test("options: defaults when nothing is set, nothing ever throws", () => {
  for (const input of [undefined, null, {}, "nonsense", 42, [], { catalog: "x", orders: 7 }]) {
    const o = resolveOptions(input as never)
    assert.equal(o.demo, false)
    assert.equal(o.apiKey, null)
    assert.equal(o.baseUrl, "https://marketplace.empik.com")
    assert.equal(o.sandbox, false)
    assert.equal(o.catalog.stateCode, "11")
    assert.equal(o.catalog.leadTimeDays, null)
    assert.equal(o.catalog.intervalMinutes, 15)
    assert.equal(o.orders.intervalMinutes, 5)
    assert.equal(Object.values(o.writes).some(Boolean), false)
  }
})

test("options: demo mode is only ever on with demo: true, never because a key is missing", () => {
  assert.equal(resolveOptions({ demo: "true" }).demo, true)
  assert.equal(resolveOptions({ demo: "yes" }).demo, false)
  assert.equal(resolveOptions({ apiKey: "" }).demo, false)
  assert.equal(Object.values(resolveOptions({ demo: true }).writes).every(Boolean), true)
  assert.equal(resolveOptions({ demo: true, writes: { orders: false } }).writes.orders, false)
})

test("options: staging has its own host, a wrong environment is rejected and never means production", () => {
  const s = resolveOptions({ apiKey: "k", environment: "staging" })
  assert.equal(s.baseUrl, "https://stg1.marketplace.empik.com")
  assert.equal(s.sandbox, true)
  const bad = resolveOptions({ apiKey: "k", environment: "stagin" })
  assert.equal(bad.environmentRejected, true)
  assert.deepEqual(connectionGaps(bad), ["environment_rejected"])
  assert.deepEqual(connectionGaps(resolveOptions({})), ["api_key"])
  assert.deepEqual(connectionGaps(resolveOptions({ demo: true })), [])
})

test("options: numbers are bounded, strings from env are read", () => {
  assert.equal(resolveOptions({ catalog: { intervalMinutes: 1 } }).catalog.intervalMinutes, 5)
  assert.equal(resolveOptions({ catalog: { intervalMinutes: "60" } }).catalog.intervalMinutes, 60)
  assert.equal(resolveOptions({ catalog: { leadTimeDays: "2" } }).catalog.leadTimeDays, 2)
  assert.equal(resolveOptions({ catalog: { leadTimeDays: 1.5 } }).catalog.leadTimeDays, null)
  assert.equal(resolveOptions({ catalog: { stockBuffer: -4 } }).catalog.stockBuffer, 0)
  assert.equal(resolveOptions({ shopId: 2001 }).shopId, "2001")
  assert.deepEqual(resolveOptions({ catalog: { additionalFields: { "gpsr-email": " a@example.com ", empty: "" } } }).catalog.additionalFields, { "gpsr-email": "a@example.com" })
})
