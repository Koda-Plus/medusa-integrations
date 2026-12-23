import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { StatusResponse } from "../../modules/bunny/lib/contract"
import { GuideFaq, GuideIntro, GuideSteps, type GuideStep, type SetupPromptSpec } from "./bunny-guide"

/*
 * THE SETUP GUIDE. The state of each step comes from this backend. The code
 * below is the same one "Copy prompt" hands to an agent.
 */

const NEEDS = ["account", "backend", "restart"] as const

const ENV = `BUNNY_STORAGE_ZONE=my-store
BUNNY_STORAGE_PASSWORD=<the zone's password, Access tab>
BUNNY_CDN_URL=https://my-store.b-cdn.net`

const PLUGIN = `// medusa-config.ts
const BUNNY = {
  storageZone: process.env.BUNNY_STORAGE_ZONE,
  storagePassword: process.env.BUNNY_STORAGE_PASSWORD,
  cdnUrl: process.env.BUNNY_CDN_URL,
  // folder: "my-store",  // only this folder of a shared zone
  // Order exports and imports: a second zone WITHOUT a pull zone
  privateZone: {
    storageZone: process.env.BUNNY_PRIVATE_ZONE,
    storagePassword: process.env.BUNNY_PRIVATE_PASSWORD,
  },
  backendUrl: process.env.MEDUSA_BACKEND_URL,
}

plugins: [{ resolve: "@koda-plus/medusa-plugin-bunny", options: BUNNY }],`

const PROVIDER = `modules: [
  {
    resolve: "@medusajs/medusa/file",
    options: {
      providers: [
        {
          resolve: "@koda-plus/medusa-plugin-bunny/providers/bunny",
          id: "bunny",
          options: {
            ...BUNNY,
            // The provider you had before: it keeps the older files
            // fallback: { resolve: "@medusajs/medusa/file-s3", options: { ... } },
          },
        },
      ],
    },
  },
],`

const KEY = `BUNNY_API_KEY=<a scoped key>`

/** The same setup as the guide, for "Copy prompt" in the page header. */
export function usePromptSpec(): SetupPromptSpec {
  const { t } = useTranslation("bunny")
  return useMemo(
    () => ({
      service: "Bunny",
      pkg: "@koda-plus/medusa-plugin-bunny",
      route: "/app/bunny",
      summary: t("subtitle"),
      needs: NEEDS.map((k) => t(`guide.intro.needs.${k}`)),
      config: `# .env\n${ENV}\n\n${PLUGIN}\n\n${PROVIDER}`,
      demo: 'demo: process.env.BUNNY_DEMO === "true",',
      migrations: false,
    }),
    [t],
  )
}

export function GuideView({ status }: { status: StatusResponse }) {
  const { t } = useTranslation("bunny")
  const p = (key: string) => <p key={key}>{t(key)}</p>
  const live = status.mode === "live"
  const step = (id: string, state: GuideStep["state"], bodies: number, more: Partial<GuideStep> = {}): GuideStep => ({
    id,
    state,
    title: t(`guide.step.${id}.title`),
    body: Array.from({ length: bodies }, (_, i) => p(`guide.step.${id}.body${i + 1}`)),
    check: t(`guide.step.${id}.check`),
    ...more,
  })
  const steps: GuideStep[] = [
    step("zone", live ? "done" : "todo", 2, { link: { label: t("guide.step.zone.link"), href: "https://dash.bunny.net/storage" } }),
    step("env", live ? "done" : "todo", 1, { code: ENV }),
    step("plugin", "done", 1, { code: PLUGIN }),
    step("provider", live && status.provider ? "done" : "todo", 2, { code: PROVIDER }),
    step("key", status.options.apiKey ? "done" : "optional", 1, { code: KEY, link: { label: t("guide.step.key.link"), href: "https://dash.bunny.net/account/api-key" } }),
    step("move", "later", 1),
  ]
  return (
    <>
      <GuideIntro title={t("guide.intro.title")} text={t("guide.intro.text")} time={t("guide.intro.time")} timeLabel={t("guide.intro.timeLabel")} needs={NEEDS.map((k) => t(`guide.intro.needs.${k}`))} needsLabel={t("guide.intro.needsLabel")} />
      <GuideSteps
        title={t("guide.title")}
        steps={steps}
        stateLabels={{ done: t("guide.stateLabels.done"), todo: t("guide.stateLabels.todo"), optional: t("guide.stateLabels.optional"), later: t("guide.stateLabels.later") }}
        checkLabel={t("guide.check")}
        copyLabel={t("guide.copy")}
        copiedLabel={t("guide.copied")}
      />
      <GuideFaq title={t("guide.faq.title")} items={([1, 2, 3, 4] as const).map((n) => ({ q: t(`guide.faq.q${n}`), a: t(`guide.faq.a${n}`) }))} />
    </>
  )
}
