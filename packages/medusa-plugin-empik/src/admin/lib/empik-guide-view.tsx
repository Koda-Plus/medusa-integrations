import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { ConnectionResponse, StatusResponse } from "../../modules/empik/lib/contract"
import { GuideChecklist, GuideFaq, GuideIntro, GuideSteps, type GuideStep, type SetupPromptSpec, type StepState } from "./empik-guide"
import { KIT_META } from "./empik-kit-meta"

/**
 * The setup guide of the Empik page: what it takes, the steps with the code
 * to paste (state read from the status and the last connection check), the
 * go-live checklist and the FAQ. The copy lives in the i18n dictionaries
 * under `guide`.
 */

const INSTALL = `npm install @koda-plus/medusa-plugin-empik
npx medusa db:migrate`

const CONFIG = `module.exports = defineConfig({
  // ...
  plugins: [
    {
      resolve: "@koda-plus/medusa-plugin-empik",
      options: {
        apiKey: process.env.EMPIK_API_KEY,
        environment: process.env.EMPIK_ENVIRONMENT, // "production" or "staging"
        catalog: {
          // regionId: "reg_...",
          // salesChannelId: "sc_...",
          stockBuffer: 0,
        },
        // Each true lets a person arm that write in the admin.
        writes: {
          offers: false,
          stock: false,
          acceptance: false,
          orders: false,
          orderStatus: false,
          documents: false,
        },
        demo: process.env.EMPIK_DEMO === "true",
      },
    },
  ],
})`

const KEY = `# .env (never in the repository)
EMPIK_API_KEY=paste-the-key-from-the-empik-panel`

const STAGING = `# .env, only while testing
EMPIK_ENVIRONMENT=staging
EMPIK_API_KEY=the-key-of-the-staging-panel`

const REGION = `catalog: {
  // The region whose PLN prices go to Empik, and the channel of the products.
  regionId: "reg_...",
  salesChannelId: "sc_...",
}`

const GPSR = `catalog: {
  // Custom offer fields, the same on every offer the plugin creates.
  additionalFields: {
    "gpsr-entity-name": "...",
    "gpsr-address": "...",
    "gpsr-zip-code": "...",
    "gpsr-city": "...",
    "gpsr-country": "...",
    "gpsr-email": "...",
  },
}`

const WRITES = `writes: {
  offers: true,
  stock: true,
  acceptance: true,
  orders: true,
  orderStatus: true,
  documents: true,
}`

const NEEDS = ["medusa", "account", "key"] as const
const CHECKS = ["key", "production", "demoOff", "shipping", "stock", "orders"] as const
const FAQ = ["match", "cards", "adopted", "accept", "delete", "polling"] as const

/** The same setup as this guide, for "Copy prompt" in the page header. */
export function usePromptSpec(): SetupPromptSpec {
  const { t } = useTranslation("empik")
  return useMemo(
    () => ({
      service: "Empik",
      pkg: KIT_META.pkg,
      route: "/app/empik",
      summary: t("subtitle"),
      needs: NEEDS.map((k) => t(`guide.intro.needs.${k}`)),
      config: `${INSTALL}\n\n${KEY}\n\n${CONFIG}`,
      demo: 'demo: process.env.EMPIK_DEMO === "true",',
    }),
    [t],
  )
}

export function GuideView({ status, connection }: { status?: StatusResponse; connection?: ConnectionResponse }) {
  const { t } = useTranslation("empik")
  const state = (done: boolean, otherwise: StepState = "todo"): StepState => (done ? "done" : otherwise)
  const step = (id: string, st: StepState, paras: string[], code?: string): GuideStep => ({
    id,
    title: t(`guide.steps.${id}.title`),
    state: st,
    body: paras.map((k) => <p key={k}>{t(`guide.steps.${id}.${k}`)}</p>),
    code,
    check: t(`guide.steps.${id}.check`),
  })
  const loaded = Boolean(status)
  const mode = status?.api.mode
  const keySet = mode === "live" || mode === "sandbox"
  const connected = Boolean(connection?.ok && !connection.demo)
  const writes = (key: string) => Boolean(status?.writers.some((w) => w.key === key && w.effective))
  /* Offers on Empik and none hidden for the missing charges: the charges are there. */
  const charged = Boolean(status && status.counts.offers.synced > 0 && !status.shopReasons.includes("NO_MIN_SHIPPING_RATE"))

  const steps: GuideStep[] = [
    step("install", state(loaded), ["p1", "p2"], INSTALL),
    step("config", state(loaded), ["p1"], CONFIG),
    step("demo", state(Boolean(status?.demo), "optional"), ["p1"]),
    step("key", state(keySet && connected), ["p1", "p2"], KEY),
    step("staging", state(mode === "sandbox", "optional"), ["p1", "p2"], STAGING),
    step("shipping", state(charged), ["p1"]),
    step("region", state(Boolean(status?.catalog.regionId && status.catalog.salesChannelId), "optional"), ["p1"], REGION),
    step("gpsr", state(Boolean(status && status.catalog.additionalFields.length > 0), "optional"), ["p1"], GPSR),
    step("writes", state(writes("stock") && writes("orders")), ["p1", "p2"], WRITES),
  ]

  const done: Record<(typeof CHECKS)[number], boolean> = {
    key: keySet && connected,
    production: mode === "live",
    demoOff: loaded && !status?.demo,
    shipping: charged && !status?.demo,
    stock: writes("stock") && !status?.demo,
    orders: writes("acceptance") && writes("orders") && writes("orderStatus") && !status?.demo,
  }
  const checklist = CHECKS.map((k) => ({ label: t(`guide.checklist.${k}`), done: done[k] }))

  return (
    <div className="flex flex-col gap-y-3">
      <GuideIntro
        title={t("guide.intro.title")}
        text={t("guide.intro.text")}
        time={t("guide.intro.time")}
        timeLabel={t("guide.intro.timeLabel")}
        needsLabel={t("guide.intro.needsLabel")}
        needs={NEEDS.map((k) => t(`guide.intro.needs.${k}`))}
      />
      <GuideSteps
        title={t("guide.stepsTitle")}
        subtitle={t("guide.stepsSubtitle")}
        steps={steps}
        stateLabels={{ done: t("guide.state.done"), todo: t("guide.state.todo"), optional: t("guide.state.optional"), later: t("guide.state.later") }}
        checkLabel={t("guide.checkLabel")}
        copyLabel={t("guide.copy")}
        copiedLabel={t("guide.copied")}
      />
      <GuideChecklist title={t("guide.checklist.title")} subtitle={t("guide.checklist.subtitle")} items={checklist} />
      <GuideFaq title={t("guide.faq.title")} items={FAQ.map((k) => ({ q: t(`guide.faq.${k}.q`), a: t(`guide.faq.${k}.a`) }))} />
    </div>
  )
}
