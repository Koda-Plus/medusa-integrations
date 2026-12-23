import { useTranslation } from "react-i18next"
import { Container, Heading, InlineTip, Text } from "@medusajs/ui"
import type { StatusResponse } from "../../modules/bunny/lib/contract"
import { bytes, count, useLocale } from "./bunny-ui"

export const SETTINGS_TABS = ["storage", "rules"] as const
export type SettingsTabId = (typeof SETTINGS_TABS)[number]

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-1 px-6 py-3 md:grid-cols-[240px_1fr]">
      <Text size="small" className="text-ui-fg-subtle">
        {label}
      </Text>
      <Text size="small" className={mono ? "break-all font-mono text-ui-fg-base" : "text-ui-fg-base"}>
        {value}
      </Text>
    </div>
  )
}

/** The options in use, as medusa-config.ts set them. Never a password or a key. */
export function StorageTab({ status }: { status: StatusResponse }) {
  const { t } = useTranslation("bunny")
  const o = status.options
  const unset = t("settings.notSet")
  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("settings.tab.storage")}</Heading>
      </div>
      <Row label={t("settings.zone")} value={o.zone || unset} mono={Boolean(o.zone)} />
      <Row label={t("settings.region")} value={o.region} mono />
      <Row label={t("settings.folder")} value={o.folder || t("settings.folderAll")} mono={Boolean(o.folder)} />
      <Row label={t("settings.cdn")} value={o.cdnUrl || unset} mono={Boolean(o.cdnUrl)} />
      <Row label={t("settings.aliases")} value={o.cdnAliases.join(", ") || t("settings.none")} mono={o.cdnAliases.length > 0} />
      <Row label={t("settings.provider")} value={t(status.provider ? "settings.providerOn" : "settings.providerOff")} />
      <Row label={t("settings.apiKey")} value={o.apiKey ? t("settings.apiKeySet") : unset} />
      <Row label={t("settings.timeout")} value={t("settings.timeoutValue", { seconds: Math.round(o.timeoutMs / 1000) })} />
      <div className="flex flex-col gap-3 px-6 py-4">
        <InlineTip variant="info" label={t("settings.never")}>
          {t("settings.neverText")}
        </InlineTip>
      </div>
    </Container>
  )
}

export function RulesTab({ status }: { status: StatusResponse }) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  const o = status.options
  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("settings.tab.rules")}</Heading>
      </div>
      <Row label={t("settings.private")} value={t(`settings.privateValue.${o.privateFiles}`)} />
      {o.privateFiles === "zone" ? <Row label={t("settings.backend")} value={o.backendUrl || t("settings.notSet")} mono={Boolean(o.backendUrl)} /> : null}
      <Row label={t("settings.delete")} value={t(`settings.deleteValue.${o.allowDelete ? (o.deleteOnlyOwn ? "own" : "all") : "off"}`)} />
      <Row label={t("settings.maxUpload")} value={bytes(o.maxUploadBytes, locale)} />
      <Row label={t("settings.heavy")} value={t("tiles.heavyHint", { size: bytes(o.heavyBytes, locale) })} />
      <Row label={t("settings.leave")} value={o.leaveHosts.join(", ") || t("settings.none")} mono={o.leaveHosts.length > 0} />
      <Row label={t("settings.sources")} value={o.usageSources ? count(o.usageSources, locale) : t("settings.none")} />
      <div className="flex flex-col gap-3 px-6 py-4">
        <InlineTip variant="info" label={t("settings.border")}>
          {t("settings.borderText")}
        </InlineTip>
      </div>
    </Container>
  )
}
