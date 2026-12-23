import { useRef } from "react"
import { useSearchParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { ArrowPath, ArrowUpTray, Bolt, ChartBar, CurrencyDollar, Key, Link, LockClosedSolid, Photo } from "@medusajs/icons"
import { Button, Container, InlineTip, toast, usePrompt } from "@medusajs/ui"
import type { BunnyMode, OverviewResponse, PhotosFilter, StatusResponse } from "../../../modules/bunny/lib/contract"
import { errorText, purgeCache, useBunnyOverview, useBunnyRefresh, useBunnyReload, useBunnyStatus } from "../../lib/bunny-api"
import { EmptyState, Section, StatTile, StatTiles, ToneBadge } from "../../lib/bunny-blocks"
import { FILE_FILTERS, FilesSection, type FilesFilter } from "../../lib/bunny-files"
import { HelpButtons, IntegrationHeader, ModeBadge, SettingsView, communityLabels, usePageNav } from "../../lib/bunny-guide"
import { GuideView, usePromptSpec } from "../../lib/bunny-guide-view"
import { BunnyIcon } from "../../lib/bunny-icon"
import { KitFetchingBar, KitLoading } from "../../lib/bunny-kit"
import { PhotosSection } from "../../lib/bunny-photos"
import { RulesTab, SETTINGS_TABS, StorageTab, type SettingsTabId } from "../../lib/bunny-settings"
import { TrafficChart, bytes, count, useLocale } from "../../lib/bunny-ui"
import { acceptOf, useUpload } from "../../lib/bunny-upload"

/**
 * Bunny by Koda Plus. Three views, kept in the URL:
 *
 * - Panel: the counters, the product photos that need a look, the files with
 *   what uses them, thirty days of traffic.
 * - Setup guide (`?view=guide`) and Settings (`?view=settings&tab=`).
 *
 * Deep links: `?photos=missing|heavy|outside` (the board counters),
 * `?product=prod_...` (the line on a product), `?files=unused`, `?folder=`.
 */

const MODE_COLOR: Record<BunnyMode, "blue" | "green" | "orange"> = { demo: "blue", live: "green", unconfigured: "orange" }
const PHOTO_FILTERS: readonly string[] = ["outside", "missing", "heavy"]

/** Scrolls the page's own column. scrollIntoView would also move the dashboard's frame, which has no scrollbar to bring it back. */
const scrollTo = (id: string) =>
  requestAnimationFrame(() => {
    const target = document.getElementById(id)
    let column = target?.parentElement ?? null
    while (column && !(column.scrollHeight > column.clientHeight && /auto|scroll/.test(getComputedStyle(column).overflowY))) column = column.parentElement
    if (target && column) column.scrollTo({ top: column.scrollTop + target.getBoundingClientRect().top - column.getBoundingClientRect().top - 12, behavior: "smooth" })
  })

const BunnyPage = () => {
  const { t, i18n } = useTranslation("bunny")
  const nav = usePageNav(SETTINGS_TABS)
  const [params, setParams] = useSearchParams()
  const status = useBunnyStatus()
  const s = status.data
  const configured = Boolean(s?.configured)
  const overview = useBunnyOverview(configured)
  const o = overview.data
  const reload = useBunnyReload()
  const { upload, progress } = useUpload(s)
  const input = useRef<HTMLInputElement>(null)
  const promptSpec = usePromptSpec()

  const folder = params.get("folder") ?? ""
  const photos = PHOTO_FILTERS.includes(params.get("photos") ?? "") ? (params.get("photos") as PhotosFilter) : null
  const files = (FILE_FILTERS as readonly string[]).includes(params.get("files") ?? "") ? (params.get("files") as FilesFilter) : ""
  const set = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }
  const onReload = async () => {
    try {
      await reload.mutateAsync()
    } catch (err) {
      toast.error(t("error", { message: errorText(err, t) }))
    }
  }
  const panel = nav.view === "panel"

  return (
    <div className="flex flex-col gap-y-3">
      <Container className="divide-y p-0">
        <IntegrationHeader
          icon={<BunnyIcon width={30} height={30} />}
          title={t("title")}
          badges={s ? <Badges status={s} /> : null}
          description={t("subtitle")}
          points={[
            { icon: <Photo />, text: t("points.files") },
            { icon: <Link />, text: t("points.usage") },
            { icon: <ArrowUpTray />, text: t("points.move") },
            { icon: <ChartBar />, text: t("points.cdn") },
            { icon: <LockClosedSolid />, text: t("points.private"), tone: "green" },
          ]}
          help={<HelpButtons spec={promptSpec} lang={i18n.language || "en"} labels={communityLabels((key, options) => t(key, options ?? {}), t("title"))} />}
          view={nav.view}
          onView={(v) => nav.go(v)}
          labels={{ panel: t("view.panel"), guide: t("view.guide"), settings: t("settings.title"), more: t("actions.more") }}
          primary={configured && panel ? { key: "upload", label: progress ? t("upload.progress", progress) : t("actions.upload"), icon: <ArrowUpTray />, loading: Boolean(progress), onClick: () => input.current?.click() } : null}
          actions={configured && panel ? [{ key: "refresh", label: t("actions.refresh"), icon: <ArrowPath />, loading: reload.isPending, onClick: () => void onReload() }] : []}
        />
        {!s && status.isLoading ? <KitLoading label={t("loading")} /> : null}
        {status.isError || (panel && overview.isError) ? (
          <div className="px-6 py-4">
            <InlineTip variant="error" label={t("title")}>
              {t("error", { message: errorText(status.error ?? overview.error, t) })}
            </InlineTip>
          </div>
        ) : null}
        {s && nav.view !== "guide" ? <Warnings status={s} /> : null}
        {s && configured && panel ? (
          o ? (
            <Tiles
              status={s}
              overview={o}
              onPhotos={(f) => {
                set({ photos: f, product: null })
                scrollTo("bunny-photos")
              }}
              onUnused={() => {
                set({ files: "unused", folder: null })
                scrollTo("bunny-files")
              }}
              onTraffic={() => (s.options.apiKey || s.mode === "demo" ? scrollTo("bunny-traffic") : nav.go("guide"))}
            />
          ) : overview.isLoading ? (
            <KitLoading label={t("loading")} />
          ) : null
        ) : null}
        {panel && o ? <KitFetchingBar active={overview.isFetching || reload.isPending} /> : null}
      </Container>

      {s && (nav.view === "guide" || (panel && !configured)) ? <GuideView status={s} /> : null}

      {s && configured && panel ? (
        <>
          {o ? <PhotosSection status={s} overview={o} filter={photos} onFilter={(f) => set({ photos: f })} productId={params.get("product")} onAll={() => set({ product: null })} /> : null}
          <FilesSection status={s} folder={folder} onFolder={(path) => set({ folder: path })} filter={files} onFilter={(f) => set({ files: f })} onDropFiles={(list) => void upload(folder, list)} />
          {o ? <TrafficSection status={s} overview={o} onGuide={() => nav.go("guide")} /> : null}
        </>
      ) : null}

      {s && nav.view === "settings" ? (
        <SettingsView
          title={t("settings.title")}
          subtitle={t("settings.subtitle")}
          value={nav.tab}
          onChange={(next: SettingsTabId) => nav.go("settings", next)}
          tabs={SETTINGS_TABS.map((id) => ({ id, label: t(`settings.tab.${id}`) }))}
        >
          {nav.tab === "storage" ? <StorageTab status={s} /> : <RulesTab status={s} />}
        </SettingsView>
      ) : null}

      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={acceptOf(s)}
        onChange={(e) => {
          const list = Array.from(e.target.files ?? [])
          e.target.value = ""
          void upload(folder, list)
        }}
      />
    </div>
  )
}

function Badges({ status }: { status: StatusResponse }) {
  const { t } = useTranslation("bunny")
  return (
    <>
      <ModeBadge color={MODE_COLOR[status.mode]} label={t(`mode.${status.mode}`)} title={t("demo.label")}>
        {status.mode === "demo" ? (
          <div className="flex flex-col gap-2">
            <p className="txt-small text-ui-fg-subtle">{t("demo.text")}</p>
            <p className="txt-small text-ui-fg-muted">{t("demo.off")}</p>
          </div>
        ) : null}
      </ModeBadge>
      {status.mode === "live" ? <ToneBadge tone={status.provider ? "green" : "orange"}>{t(status.provider ? "provider.on" : "provider.off")}</ToneBadge> : null}
    </>
  )
}

/** Only what waits for a person: a missing option, or the provider that is not registered yet. */
function Warnings({ status }: { status: StatusResponse }) {
  const { t } = useTranslation("bunny")
  if (status.mode === "demo" || (status.configured && status.provider)) return null
  return (
    <div className="px-6 py-4">
      <InlineTip variant="warning" label={t(status.configured ? "providerOff.label" : "missing.label")}>
        {status.configured ? t("providerOff.text") : t("missing.text", { names: status.missing.join(", ") })}
      </InlineTip>
    </div>
  )
}

function Tiles({ status, overview, onPhotos, onUnused, onTraffic }: { status: StatusResponse; overview: OverviewResponse; onPhotos: (f: PhotosFilter) => void; onUnused: () => void; onTraffic: () => void }) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  const { files, photos, account, usage } = overview
  const none = t("tiles.none")
  return (
    <StatTiles columns={6}>
      <StatTile label={t("tiles.files")} value={count(files.files, locale)} hint={bytes(files.bytes, locale)} onClick={() => scrollTo("bunny-files")} />
      <StatTile label={t("tiles.missing")} value={count(photos.missing, locale)} hint={photos.missing ? t("tiles.missingHint") : none} tone={photos.missing ? "red" : "grey"} onClick={() => onPhotos("missing")} />
      <StatTile label={t("tiles.outside")} value={count(photos.outside, locale)} hint={t("tiles.outsideHint", { photos: count(photos.photos, locale) })} tone={photos.outside ? "blue" : "grey"} onClick={() => onPhotos("outside")} />
      <StatTile label={t("tiles.heavy")} value={count(photos.heavy, locale)} hint={t("tiles.heavyHint", { size: bytes(status.options.heavyBytes, locale) })} tone={photos.heavy ? "orange" : "grey"} onClick={() => onPhotos("heavy")} />
      <StatTile label={t("tiles.unused")} value={usage.complete ? count(files.unused, locale) : "?"} hint={t(usage.complete ? "tiles.unusedHint" : "tiles.unknown")} onClick={onUnused} />
      <StatTile
        label={t("tiles.traffic")}
        value={account?.traffic ? bytes(account.traffic.bytes, locale) : t("tiles.trafficOff")}
        hint={account?.traffic ? t("tiles.trafficHint", { rate: account.traffic.hitRate.toLocaleString(locale, { maximumFractionDigits: 1 }) }) : t("tiles.trafficOffHint")}
        onClick={onTraffic}
      />
    </StatTiles>
  )
}

function TrafficSection({ status, overview, onGuide }: { status: StatusResponse; overview: OverviewResponse; onGuide: () => void }) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  const prompt = usePrompt()
  const refresh = useBunnyRefresh()
  const account = overview.account
  const traffic = account?.traffic
  const purge = async () => {
    if (!(await prompt({ title: t("purge.title"), description: t("purge.text"), confirmText: t("purge.all"), cancelText: t("actions.cancel"), variant: "confirmation" }))) return
    try {
      const r = await purgeCache({ folder: "" })
      toast.success(t("purge.done"), r.demo ? { description: t("purge.demo") } : undefined)
      await refresh()
    } catch (err) {
      toast.error(errorText(err, t))
    }
  }
  return (
    <Section
      id="bunny-traffic"
      icon={<ChartBar />}
      title={t("traffic.title")}
      points={
        traffic
          ? [
              { icon: <ChartBar />, text: t("traffic.points.days") },
              { icon: <Bolt />, text: t("traffic.points.cache", { rate: traffic.hitRate.toLocaleString(locale, { maximumFractionDigits: 1 }) }) },
              { icon: <Link />, text: t("traffic.points.requests", { count: count(traffic.requests, locale) as unknown as number }) },
              account?.monthCharges ? { icon: <CurrencyDollar />, text: t("traffic.points.cost", { cost: account.monthCharges.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }) } : null,
            ]
          : undefined
      }
      actions={
        account && (status.mode === "demo" || account.error?.code !== "unauthorized") ? (
          <Button size="small" variant="secondary" onClick={() => void purge()}>
            <Bolt />
            {t("purge.all")}
          </Button>
        ) : null
      }
    >
      {traffic ? (
        <TrafficChart traffic={traffic} />
      ) : account?.error ? (
        <div className="px-6 py-4">
          <InlineTip variant="warning" label={t("traffic.off")}>
            {t("traffic.error", { message: account.error.code === "no_pull_zone" ? t("traffic.noPullZone") : t(`errors.${account.error.code}`, { defaultValue: account.error.message }) })}
          </InlineTip>
        </div>
      ) : (
        <EmptyState
          compact
          icon={<Key />}
          title={t("traffic.off")}
          points={[
            { icon: <Key />, text: t("traffic.offPoints.key") },
            { icon: <LockClosedSolid />, text: t("traffic.offPoints.scope") },
          ]}
          action={
            <Button size="small" variant="secondary" onClick={onGuide}>
              {t("view.guide")}
            </Button>
          }
        />
      )}
    </Section>
  )
}

export const config = defineRouteConfig({
  label: "Bunny",
  rank: 98,
  icon: BunnyIcon,
})

export default BunnyPage
