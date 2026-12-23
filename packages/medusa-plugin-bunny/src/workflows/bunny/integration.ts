import { integrationEn, integrationPl } from "../../modules/bunny/lib/integration-texts"
import type { ProductPhotosDto } from "../../modules/bunny/lib/contract"
import { KIT_META } from "../../modules/bunny/lib/kit-meta"
import { integrationRoutes, type CounterDraft, type MessageDraft, type SummaryDraft } from "../../modules/bunny/lib/kit-routes"
import { providerActive } from "../../modules/bunny/lib/provider-mark"
import { loadPhotos, photoTotals } from "./photos"
import { bunnyService } from "./runtime"

/**
 * koda.integration/1 for Bunny: the manifest, one line about a product's
 * photos, and the board counters.
 *
 *   GET /admin/bunny/integration
 *   GET /admin/bunny/integration/summary?entity=product&ids=prod_1,prod_2
 *   GET /admin/bunny/integration/attention?scope=products
 */

const texts = { en: integrationEn, pl: integrationPl }

export function summaryOf(p: ProductPhotosDto): SummaryDraft {
  const { photos, bunny, outside, heavy, missing } = p.counts
  const line = (key: string, count: number): MessageDraft => ({ key: `integration.product.${key}`, params: { count } })
  const base = {
    counts: { photos, bunny, outside, heavy, missing },
    detail: line("photos", photos),
    links: [{ kind: "admin" as const, href: `/bunny?product=${p.id}` }],
    widget: "bunny.product",
  }
  if (!photos) return { state: "none", title: { key: "integration.product.none" }, widget: "bunny.product" }
  if (missing) return { ...base, state: "failed", title: line("missing", missing) }
  if (heavy) return { ...base, state: "attention", title: line("heavy", heavy) }
  if (outside) return { ...base, state: "active", title: line("outside", outside) }
  return { ...base, state: "ok", title: { key: bunny ? "integration.product.ok" : "integration.product.left" } }
}

export const bunnyIntegration = integrationRoutes({
  ns: KIT_META.ns,
  package: KIT_META.pkg,
  version: KIT_META.version,
  name: KIT_META.name,
  kind: "integration",
  adminPath: "/bunny",
  entities: ["product"],
  attention: ["products"],
  widgets: [{ id: "bunny.product", zone: "product.details" }],
  texts,
  externalHosts: ["dash.bunny.net"],

  async status(ctx) {
    const svc = bunnyService(ctx.scope)
    const problems: MessageDraft[] = []
    if (svc.isDemo()) problems.push({ key: "integration.problem.demo" })
    else if (!svc.isConfigured()) problems.push({ key: "integration.problem.not_configured" })
    else if (!providerActive()) problems.push({ key: "integration.problem.provider" })
    return { mode: svc.isDemo() ? "demo" : svc.isConfigured() ? "live" : "off", configured: svc.isConfigured(), lastSyncAt: null, problems }
  },

  async summarize(ctx, _entity, ids) {
    if (!bunnyService(ctx.scope).isConfigured()) return new Map()
    const wanted = new Set(ids)
    return new Map((await loadPhotos(ctx.scope)).filter((p) => wanted.has(p.id)).map((p) => [p.id, summaryOf(p)]))
  },

  async count(ctx, scopes) {
    if (!scopes.includes("products") || !bunnyService(ctx.scope).isConfigured()) return []
    const t = photoTotals(await loadPhotos(ctx.scope))
    const counters: CounterDraft[] = [
      { key: "photos_missing", scope: "products", count: t.productsMissing, tone: "red", entity: "product", link: { kind: "admin", href: "/bunny?photos=missing" } },
      { key: "photos_heavy", scope: "products", count: t.heavy, tone: "orange", link: { kind: "admin", href: "/bunny?photos=heavy" } },
      { key: "photos_outside", scope: "products", count: t.productsOutside, tone: "blue", entity: "product", link: { kind: "admin", href: "/bunny?photos=outside" } },
    ]
    return counters.filter((c) => c.count > 0)
  },
})
