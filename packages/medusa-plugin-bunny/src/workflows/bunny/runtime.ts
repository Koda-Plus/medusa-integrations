/**
 * Shared plumbing: the module service, one storage and one account client per
 * service, and small caches. The demo swaps both clients for its own, so every
 * other file here works the same in both modes.
 */
import type { MedusaContainer } from "@medusajs/framework/types"
import { BUNNY_MODULE } from "../../modules/bunny/lib/constants"
import { HttpAccount, type BunnyAccount } from "../../modules/bunny/lib/account"
import { assertConfigured, type ResolvedBunnyOptions } from "../../modules/bunny/lib/options"
import { HttpStorage, type BunnyStorage } from "../../modules/bunny/lib/storage"
import type KodaBunnyModuleService from "../../modules/bunny/service"
import { BunnyDemo } from "./demo"

export type Scope = MedusaContainer | { resolve<T = unknown>(key: string, options?: { allowUnregistered?: boolean }): T }

export const resolve = <T>(scope: Scope, key: string): T => (scope as { resolve<R>(k: string): R }).resolve<T>(key)

export function resolveOptional<T>(scope: Scope, key: string): T | null {
  try {
    return ((scope as { resolve<R>(k: string, o?: { allowUnregistered?: boolean }): R }).resolve<T>(key, { allowUnregistered: true }) ?? null) as T | null
  } catch {
    return null
  }
}

export const bunnyService = (scope: Scope): KodaBunnyModuleService => resolve<KodaBunnyModuleService>(scope, BUNNY_MODULE)

export interface BunnyRuntime {
  svc: KodaBunnyModuleService
  /** In demo mode with the sample zone and CDN address filled in. */
  o: ResolvedBunnyOptions
  storage: BunnyStorage
  account: BunnyAccount | null
  demo: BunnyDemo | null
  cache: Map<string, { until: number; value: Promise<unknown> }>
}

const runtimes = new WeakMap<object, BunnyRuntime>()

/** Throws `not_configured` (409) when an option is missing. */
export function runtimeOf(scope: Scope): BunnyRuntime {
  const svc = bunnyService(scope)
  const known = runtimes.get(svc)
  if (known) return known
  const options = svc.getOptions()
  assertConfigured(options)
  const demo = options.demo ? new BunnyDemo(options) : null
  const o = demo?.options ?? options
  const rt: BunnyRuntime = {
    svc,
    o,
    storage: demo ?? new HttpStorage(o, o.timeoutMs),
    account: demo ?? (o.apiKey ? new HttpAccount(o) : null),
    demo,
    cache: new Map(),
  }
  runtimes.set(svc, rt)
  return rt
}

/** One load per key at a time, kept for `ms`; a failure is not kept. */
export function cached<T>(rt: BunnyRuntime, key: string, ms: number, fresh: boolean, load: () => Promise<T>): Promise<T> {
  const hit = rt.cache.get(key)
  if (!fresh && hit && hit.until > Date.now()) return hit.value as Promise<T>
  const value = load()
  const entry = { until: Date.now() + ms, value }
  rt.cache.set(key, entry)
  value.catch(() => {
    if (rt.cache.get(key) === entry) rt.cache.delete(key)
  })
  return value
}

export function forget(rt: BunnyRuntime, ...keys: string[]): void {
  for (const key of keys) rt.cache.delete(key)
}
