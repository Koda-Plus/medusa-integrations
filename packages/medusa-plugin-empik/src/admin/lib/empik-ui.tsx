import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { CogSixTooth, Eye, ServerStack, ShoppingCart, TriangleLeftMini, TriangleRightMini } from "@medusajs/icons"
import { Button, Text } from "@medusajs/ui"
import type { ApiMode, StatusResponse } from "../../modules/empik/lib/contract"
import { Section, ToneBadge, type Tone } from "./empik-blocks"

/** The settings tabs of the page (`?view=settings&tab=`). */
export const SETTINGS_TABS = ["connection", "catalog"] as const
export type SettingsTabId = (typeof SETTINGS_TABS)[number]

export const API_TONE: Record<ApiMode, Tone> = { live: "green", sandbox: "orange", demo: "blue", missing_key: "orange", blocked: "red" }

/** Empik prices are in major units, like Medusa's. */
export function fmtMoney(price: { amount: number; currency_code: string } | null, lang: string): string {
  if (!price) return "-"
  return new Intl.NumberFormat(lang, { style: "currency", currency: price.currency_code.toUpperCase() }).format(price.amount)
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-y-1">
      <Text size="xsmall" className="text-ui-fg-muted">
        {label}
      </Text>
      <div className="txt-small flex min-w-0 flex-wrap items-center gap-1.5 break-words text-ui-fg-base">{children}</div>
    </div>
  )
}

export function Mono({ value, fallback }: { value: string | null; fallback?: string }) {
  const { t } = useTranslation("empik")
  return value ? <span className="break-all font-mono txt-compact-xsmall">{value}</span> : <span className="text-ui-fg-muted">{fallback ?? t("settings.defaultValue")}</span>
}

/** Previous and next under a list, hidden while everything fits on one page. */
export function Pager({ offset, size, count, onOffset }: { offset: number; size: number; count: number; onOffset: (offset: number) => void }) {
  const { t } = useTranslation("empik")
  if (count <= size) return null
  return (
    <div className="flex items-center justify-between px-6 py-3">
      <Text size="xsmall" className="tabular-nums text-ui-fg-muted">
        {t("list.page", { from: offset + 1, to: Math.min(offset + size, count), count })}
      </Text>
      <div className="flex gap-x-1">
        <Button size="small" variant="transparent" disabled={offset === 0} onClick={() => onOffset(Math.max(0, offset - size))} aria-label={t("list.prev")}>
          <TriangleLeftMini />
        </Button>
        <Button size="small" variant="transparent" disabled={offset + size >= count} onClick={() => onOffset(offset + size)} aria-label={t("list.next")}>
          <TriangleRightMini />
        </Button>
      </div>
    </div>
  )
}

function OptionsSection({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  const { t } = useTranslation("empik")
  return (
    <Section
      icon={icon}
      title={title}
      points={[
        { icon: <Eye />, text: t("settings.points.readOnly"), tone: "blue" },
        { icon: <CogSixTooth />, text: t("settings.points.config") },
      ]}
      pointsLabel={t("settings.subtitle")}
    >
      <div className="grid grid-cols-1 gap-4 px-6 py-4 sm:grid-cols-3">{children}</div>
    </Section>
  )
}

/** How the plugin talks to Empik, read only: set in medusa-config.ts. */
export function ConnectionTab({ status }: { status: StatusResponse }) {
  const { t } = useTranslation("empik")
  const a = status.api
  return (
    <OptionsSection title={t("settings.tab.connection")} icon={<ServerStack />}>
      <Fact label={t("settings.api")}>
        <ToneBadge tone={API_TONE[a.mode]} dot>
          {t(`settings.apiValue.${a.mode}`)}
        </ToneBadge>
      </Fact>
      <Fact label={t("settings.host")}>
        <Mono value={a.host} />
      </Fact>
      <Fact label={t("settings.timeout")}>
        <span className="tabular-nums">{t("settings.seconds", { count: Math.round(a.timeoutMs / 100) / 10 })}</span>
      </Fact>
      <Fact label={t("settings.demo")}>
        <ToneBadge tone={status.demo ? "blue" : "grey"}>{status.demo ? t("settings.on") : t("settings.off")}</ToneBadge>
      </Fact>
    </OptionsSection>
  )
}

/** Where the offers come from, what they carry and how often the plugin syncs, read only. */
export function CatalogTab({ status }: { status: StatusResponse }) {
  const { t } = useTranslation("empik")
  const c = status.catalog
  const o = status.orders
  return (
    <OptionsSection title={t("settings.tab.catalog")} icon={<ShoppingCart />}>
      <Fact label={t("settings.region")}>
        <Mono value={c.regionId} />
      </Fact>
      <Fact label={t("settings.salesChannel")}>
        <Mono value={c.salesChannelId} />
      </Fact>
      <Fact label={t("settings.stockBuffer")}>
        <span className="tabular-nums">{t("settings.units", { count: c.stockBuffer })}</span>
      </Fact>
      <Fact label={t("settings.leadTime")}>
        {c.leadTimeDays === null ? <span className="text-ui-fg-muted">{t("settings.shopDefault")}</span> : <span className="tabular-nums">{t("settings.days", { count: c.leadTimeDays })}</span>}
      </Fact>
      <Fact label={t("settings.logisticClass")}>
        <Mono value={c.logisticClass} fallback={t("settings.shopDefault")} />
      </Fact>
      <Fact label={t("settings.additionalFields")}>
        {c.additionalFields.length > 0 ? c.additionalFields.map((f) => <ToneBadge key={f}>{f}</ToneBadge>) : <span className="text-ui-fg-muted">{t("settings.none")}</span>}
      </Fact>
      <Fact label={t("settings.catalogInterval")}>
        <span className="tabular-nums">{t("settings.minutes", { count: c.intervalMinutes })}</span>
      </Fact>
      <Fact label={t("settings.ordersInterval")}>
        <span className="tabular-nums">{t("settings.minutes", { count: o.intervalMinutes })}</span>
      </Fact>
      <Fact label={t("settings.shippingOption")}>
        <Mono value={o.shippingOptionId} fallback={t("settings.shippingOptionDefault")} />
      </Fact>
    </OptionsSection>
  )
}
