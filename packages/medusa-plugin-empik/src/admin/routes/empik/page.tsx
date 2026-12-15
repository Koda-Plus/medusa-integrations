import { useTranslation } from "react-i18next"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { ArrowPath, BoltSolid, CheckCircle, Clock, CurrencyDollar, ExclamationCircle, Eye, EyeSlash, Key, PencilSquare, ServerStack, ShoppingCart, SquaresPlus, TruckFast } from "@medusajs/icons"
import { Container, InlineTip, Text, toast } from "@medusajs/ui"
import { KitFetchingBar, KitLoading, announce } from "../../lib/empik-kit"
import { HelpButtons, IntegrationHeader, ModeBadge, SettingsView, communityLabels, usePageNav } from "../../lib/empik-guide"
import { Section, StatTile, StatTiles, ToneBadge } from "../../lib/empik-blocks"
import { GuideView, usePromptSpec } from "../../lib/empik-guide-view"
import { errorMessage, useEmpikConnection, useEmpikStatus } from "../../lib/empik-api"
import { EmpikIcon } from "../../lib/empik-icon"
import { OffersSection, WritersSection } from "../../lib/empik-catalog"
import { OrdersSection } from "../../lib/empik-orders"
import { API_TONE, CatalogTab, ConnectionTab, Fact, SETTINGS_TABS, type SettingsTabId } from "../../lib/empik-ui"
import type { ConnectionResponse, StatusResponse } from "../../../modules/empik/lib/contract"

/* The host of the koda.integration/1 cards learns about this plugin. */
announce({ ns: "empik", name: "Empik", adminPath: "/empik", Icon: EmpikIcon })

/**
 * Empik by Koda Plus. Panel: the counters, the orders (what waits for a
 * decision first), the offers, the writers and the connection. Setup guide
 * and the options in use behind the tabs.
 */
const EmpikPage = () => {
  const { t, i18n } = useTranslation("empik")
  const nav = usePageNav(SETTINGS_TABS)
  const status = useEmpikStatus()
  const connection = useEmpikConnection()
  const s = status.data
  const promptSpec = usePromptSpec()
  const lang = i18n.language || "en"
  const community = communityLabels((key, options) => t(key, options), `${t("title")} ${t("by")}`)

  const onRefresh = async () => {
    const r = await status.refetch()
    if (r.isError) toast.error(t("toast.error", { error: errorMessage(r.error) }))
    else toast.success(t("toast.refreshed"))
  }
  const onCheck = async () => {
    const r = await connection.refetch()
    if (r.isError) toast.error(t("toast.error", { error: errorMessage(r.error) }))
    else if (r.data?.ok) toast.success(t("toast.connected", { name: r.data.shop.name }))
    else toast.error(t("toast.notConnected"))
  }
  const refresh = { key: "refresh", label: t("actions.refresh"), icon: <ArrowPath />, loading: status.isFetching, onClick: () => void onRefresh() }
  const check = { key: "check", label: t("actions.check"), icon: <BoltSolid />, loading: connection.isFetching, onClick: () => void onCheck() }
  const canCheck = Boolean(s && s.api.mode !== "missing_key" && s.api.mode !== "blocked")

  return (
    <div className="flex flex-col gap-y-3">
      <Container className="divide-y p-0">
        <IntegrationHeader
          icon={<EmpikIcon width={28} height={28} className="shrink-0" />}
          title={t("title")}
          badges={
            s?.demo ? (
              <ModeBadge color="blue" label={t("mode.demo")} title={t("mode.demoTitle")}>
                <Text size="small">{t("mode.demoText")}</Text>
              </ModeBadge>
            ) : s?.api.mode === "sandbox" ? (
              <ModeBadge color="orange" label={t("mode.sandbox")} title={t("mode.sandboxTitle")}>
                <Text size="small">{t("mode.sandboxText", { host: s.api.host })}</Text>
              </ModeBadge>
            ) : null
          }
          description={t("subtitle")}
          points={[
            { icon: <SquaresPlus />, text: t("points.catalog") },
            { icon: <CurrencyDollar />, text: t("points.stock") },
            { icon: <ShoppingCart />, text: t("points.orders") },
            { icon: <TruckFast />, text: t("points.status") },
            { icon: <PencilSquare />, text: t("points.writers") },
          ]}
          help={<HelpButtons spec={promptSpec} lang={lang} labels={community} />}
          view={nav.view}
          onView={(v) => nav.go(v)}
          labels={{ panel: t("view.panel"), guide: t("view.guide"), settings: t("view.settings"), more: t("actions.more") }}
          primary={nav.view === "panel" && canCheck ? check : null}
          actions={nav.view === "guide" ? [] : [refresh]}
        />
        <KitFetchingBar active={status.isFetching && !status.isLoading} />
        {status.isError ? (
          <div className="px-6 py-4">
            <InlineTip variant="error" label={t("title")}>
              {t("error", { message: errorMessage(status.error) })}
            </InlineTip>
          </div>
        ) : null}
        {nav.view !== "guide" && !s && status.isLoading ? <KitLoading label={t("loading")} /> : null}
        {nav.view === "panel" && s ? (
          <StatTiles columns={4}>
            <StatTile label={t("stats.offers")} value={s.counts.offers.synced} hint={t("stats.offersHint")} icon={<SquaresPlus />} tone="green" />
            <StatTile label={t("stats.problems")} value={s.counts.offers.error} hint={t("stats.problemsHint")} icon={<ExclamationCircle />} tone={s.counts.offers.error > 0 ? "red" : "grey"} />
            <StatTile label={t("stats.orders")} value={s.counts.orders.imported} hint={t("stats.ordersHint")} icon={<CheckCircle />} />
            <StatTile label={t("stats.waiting")} value={s.counts.waiting} hint={t("stats.waitingHint")} icon={<Clock />} tone={s.counts.waiting > 0 ? "orange" : "grey"} />
          </StatTiles>
        ) : null}
      </Container>

      {nav.view === "guide" ? <GuideView status={s} connection={connection.data} /> : null}

      {nav.view === "settings" && s ? (
        <SettingsView
          title={t("settings.title")}
          subtitle={t("settings.subtitle")}
          value={nav.tab}
          onChange={(tab: SettingsTabId) => nav.go("settings", tab)}
          tabs={[
            { id: "connection", label: t("settings.tab.connection") },
            { id: "catalog", label: t("settings.tab.catalog") },
          ]}
        >
          {nav.tab === "catalog" ? <CatalogTab status={s} /> : <ConnectionTab status={s} />}
        </SettingsView>
      ) : null}

      {nav.view === "panel" && s ? (
        <>
          {/* Without a connection the first thing to do is the connection. */}
          {s.gaps.length > 0 ? <ConnectionCard status={s} result={connection.data} lang={lang} /> : null}
          <OrdersSection status={s} />
          <OffersSection status={s} />
          <WritersSection status={s} />
          {s.gaps.length === 0 ? <ConnectionCard status={s} result={connection.data} lang={lang} /> : null}
        </>
      ) : null}
    </div>
  )
}

function ConnectionCard({ status, result, lang }: { status: StatusResponse; result?: ConnectionResponse; lang: string }) {
  const { t } = useTranslation("empik")
  const a = status.api
  const when = (v: string | null) => (v ? new Date(v).toLocaleString(lang) : t("connection.never"))
  return (
    <Section
      id="empik-connection"
      icon={<ServerStack />}
      title={t("connection.title")}
      badges={
        status.gaps.length > 0 ? (
          <ToneBadge tone="orange" dot>
            {t("connection.notReady")}
          </ToneBadge>
        ) : null
      }
      points={[
        { icon: <Key />, text: t("connection.points.key") },
        { icon: <Eye />, text: t("connection.points.read") },
        { icon: <EyeSlash />, text: t("connection.points.masked") },
      ]}
    >
      {status.gaps.length > 0 ? (
        <div className="flex flex-col gap-y-2 px-6 py-4">
          {status.gaps.map((g) => (
            <InlineTip key={g} variant="warning" label={t("connection.notReady")}>
              {t(`connection.gaps.${g}`)}
            </InlineTip>
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 px-6 py-4 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label={t("connection.mode")}>
          <ToneBadge tone={API_TONE[a.mode]} dot>
            {t(`settings.apiValue.${a.mode}`)}
          </ToneBadge>
        </Fact>
        <Fact label={t("connection.host")}>
          <span className="break-all font-mono txt-compact-xsmall">{a.host}</span>
        </Fact>
        <Fact label={t("connection.lastCatalogRun")}>{when(status.lastCatalogRunAt)}</Fact>
        <Fact label={t("connection.lastOrdersRun")}>{when(status.lastOrdersRunAt)}</Fact>
      </div>
      <div className="flex flex-col gap-y-3 px-6 py-4">
        {!result ? (
          <Text size="small" className="text-ui-fg-subtle">
            {a.mode === "blocked" ? t("connection.blocked") : a.mode === "missing_key" ? t("connection.missingKey") : t("connection.neverChecked")}
          </Text>
        ) : result.ok ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Fact label={t("connection.shop")}>
                <span className="font-medium">{result.shop.name}</span>
                <ToneBadge tone={result.shop.open ? "green" : "orange"} dot>
                  {result.shop.open ? t("connection.shopOpen") : t("connection.shopClosed")}
                </ToneBadge>
              </Fact>
              <Fact label={t("connection.shopId")}>
                <span className="font-mono txt-compact-xsmall">{result.shop.id}</span>
              </Fact>
              {result.logisticClasses ? (
                <Fact label={t("connection.logisticClasses")}>
                  {result.logisticClasses.map((c) => (
                    <ToneBadge key={c.code} tone={c.code === status.catalog.logisticClass ? "green" : "grey"} title={c.label}>
                      {c.code}
                    </ToneBadge>
                  ))}
                </Fact>
              ) : null}
            </div>
            {!result.shop.open ? (
              <InlineTip variant="warning" label={t("connection.shopClosed")}>
                {t("connection.shopClosedText")}
              </InlineTip>
            ) : null}
            {result.logisticClassFound === false ? (
              <InlineTip variant="warning" label={t("connection.logisticClasses")}>
                {t("connection.logisticClassMissing", { code: status.catalog.logisticClass })}
              </InlineTip>
            ) : null}
            <Text size="xsmall" className="text-ui-fg-muted">
              {t("connection.checkedAt", { date: new Date(result.checked_at).toLocaleString(lang) })}
            </Text>
          </>
        ) : (
          <InlineTip variant="error" label={t("connection.title")}>
            {result.error === "blocked" ? t("connection.blocked") : result.error === "missing_key" ? t("connection.missingKey") : result.status === 401 ? t("connection.unauthorized") : t("connection.failed", { error: result.error })}
          </InlineTip>
        )}
      </div>
    </Section>
  )
}

export const config = defineRouteConfig({
  label: "nav",
  translationNs: "empik",
  icon: EmpikIcon,
})

export default EmpikPage
