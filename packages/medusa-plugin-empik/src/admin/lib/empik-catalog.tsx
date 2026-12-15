import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ArrowDownTray, ArrowPath, ArrowUpRightOnBox, ExclamationCircle, EyeSlash, MagnifyingGlass, PencilSquare, ShieldCheck, SquaresPlus } from "@medusajs/icons"
import { Button, InlineTip, Switch, Text, toast, usePrompt } from "@medusajs/ui"
import { OFFER_STATES, type OfferState, type WriterKey } from "../../modules/empik/lib/constants"
import type { CatalogRunResult, OfferDto, StatusResponse, WriterDto } from "../../modules/empik/lib/contract"
import { downloadMissingCards, errorMessage, useEmpikOffers, useSetWriter, useSyncCatalog } from "./empik-api"
import { EmptyState, FilterBar, FilterButton, RowActions, SearchInput, Section, ToneBadge, useDebouncedValue, type Tone } from "./empik-blocks"
import { KitSkeletonRows } from "./empik-kit"
import { Pager, fmtMoney } from "./empik-ui"

const STATE_TONE: Record<OfferState, Tone> = { pending: "blue", sending: "blue", synced: "green", error: "red", inactive: "grey" }

/** The state of the offer; one on Empik that buyers do not see is never shown as green. */
export function OfferStateBadge({ offer }: { offer: OfferDto }) {
  const { t } = useTranslation("empik")
  const hidden = offer.state === "synced" && offer.active === false
  return (
    <ToneBadge tone={hidden ? "orange" : STATE_TONE[offer.state]} dot>
      {hidden ? t("offers.hidden") : t(`offers.state.${offer.state}`)}
    </ToneBadge>
  )
}

/** What keeps the variant off Empik, or hidden there, in sentences. */
export function OfferProblems({ offer }: { offer: OfferDto }) {
  const { t } = useTranslation("empik")
  const inactivity = offer.listed && offer.active === false ? offer.inactivity : []
  if (offer.problems.length === 0 && inactivity.length === 0 && !offer.lastError) return null
  return (
    <ul className="flex flex-col gap-y-0.5">
      {offer.problems.map((p) => (
        <li key={p} className="flex items-start gap-x-1.5 text-ui-fg-subtle txt-compact-xsmall">
          <ExclamationCircle className="mt-px size-3.5 shrink-0 text-ui-tag-red-icon" />
          {t(`offers.problem.${p}`)}
        </li>
      ))}
      {inactivity.map((r) => (
        <li key={r} className="flex items-start gap-x-1.5 text-ui-fg-subtle txt-compact-xsmall">
          <EyeSlash className="mt-px size-3.5 shrink-0 text-ui-tag-orange-icon" />
          {t(`offers.inactivity.${r}`, { defaultValue: t("offers.inactivityOther", { code: r }) })}
        </li>
      ))}
      {offer.lastError ? (
        <li className="flex items-start gap-x-1.5 break-words text-ui-fg-subtle txt-compact-xsmall">
          <ExclamationCircle className="mt-px size-3.5 shrink-0 text-ui-tag-red-icon" />
          {t("offers.lastError", { error: offer.lastError })}
        </li>
      ) : null}
    </ul>
  )
}

/** The writers: both switches, who flipped the toggle, the breaker. Outside demo, arming asks first and says what it changes. */
export function WritersSection({ status }: { status: StatusResponse }) {
  const { t, i18n } = useTranslation("empik")
  const lang = i18n.language || "en"
  const set = useSetWriter()
  const prompt = usePrompt()
  const [busy, setBusy] = useState<WriterKey | null>(null)
  const flip = async (w: WriterDto, armed: boolean) => {
    const name = t(`writers.key.${w.key}`)
    if (armed && !status.demo) {
      const ok = await prompt({
        title: t("writers.confirmTitle", { name }),
        description: t(`writers.confirm.${w.key}`),
        confirmText: t("writers.confirmYes"),
        cancelText: t("actions.cancel"),
        variant: "confirmation",
      })
      if (!ok) return
    }
    setBusy(w.key)
    try {
      await set.mutateAsync({ key: w.key, armed })
      toast.success(t(armed ? "writers.armed" : "writers.disarmed", { name }))
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }
  return (
    <Section
      id="empik-writers"
      icon={<PencilSquare />}
      title={t("writers.title")}
      points={[
        { icon: <ShieldCheck />, text: t("writers.points.two") },
        { icon: <ExclamationCircle />, text: t("writers.points.breaker") },
      ]}
    >
      {status.writers.map((w) => (
        <div key={w.key} className="flex flex-wrap items-start justify-between gap-3 px-6 py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Text size="small" weight="plus">
                {t(`writers.key.${w.key}`)}
              </Text>
              <ToneBadge tone={w.effective ? "green" : w.requested ? "orange" : "grey"} dot>
                {w.effective ? t("writers.on") : w.requested ? t("writers.blocked") : t("writers.off")}
              </ToneBadge>
            </div>
            <Text size="xsmall" className="text-ui-fg-subtle">
              {t(`writers.what.${w.key}`)}
            </Text>
            {w.blockers.map((b) => (
              <Text key={b} size="xsmall" className="text-ui-fg-muted">
                {t(`writers.blocker.${b}`, { key: w.key })}
              </Text>
            ))}
            {w.modeChanged ? (
              <Text size="xsmall" className="text-ui-fg-muted">
                {t("writers.modeChanged")}
              </Text>
            ) : null}
            {w.tripReason ? (
              <Text size="xsmall" className="break-words text-ui-tag-red-text">
                {w.tripReason}
              </Text>
            ) : null}
            {w.changedBy && w.changedAt ? (
              <Text size="xsmall" className="text-ui-fg-muted">
                {t("writers.changed", { who: w.changedBy, date: new Date(w.changedAt).toLocaleString(lang) })}
              </Text>
            ) : null}
          </div>
          <Switch checked={w.requested} disabled={busy === w.key || (!w.requested && w.blockers.length > 0)} onCheckedChange={(v) => void flip(w, v)} aria-label={t(`writers.key.${w.key}`)} />
        </div>
      ))}
    </Section>
  )
}

const PAGE = 25
type OfferFilter = OfferState | "no_card" | ""

function runToast(r: CatalogRunResult, t: (k: string, o?: Record<string, unknown>) => string) {
  if (r.status === "skipped") toast.info(t("offers.running"))
  else if (r.status === "failed") toast.error(t("offers.failed", { error: r.error }))
  else {
    const text = t("offers.ran", { sent: r.sent.offers + r.sent.stock + r.sent.prices, accepted: r.accepted, refused: r.refused, waiting: r.waiting })
    if (r.errors.length > 0) toast.warning(text, { description: r.errors[0] })
    else toast.success(text)
  }
}

/** The variants as Empik offers: state, the price and quantity Empik confirmed, and what is in the way. */
export function OffersSection({ status }: { status: StatusResponse }) {
  const { t, i18n } = useTranslation("empik")
  const lang = i18n.language || "en"
  const [filter, setFilter] = useState<OfferFilter>("")
  const [search, setSearch] = useState("")
  const [offset, setOffset] = useState(0)
  const [saving, setSaving] = useState(false)
  const q = useDebouncedValue(search, 300)
  const list = useEmpikOffers({ filter, q, limit: PAGE, offset })
  const sync = useSyncCatalog()
  const rows: OfferDto[] = list.data?.offers ?? []
  const { offers: counts, noCard } = status.counts
  const pick = (f: OfferFilter) => (setFilter(filter === f ? "" : f), setOffset(0))
  const onSync = async () => {
    try {
      runToast(await sync.mutateAsync(), (k, o) => t(k, o))
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  const onDownload = async () => {
    setSaving(true)
    try {
      await downloadMissingCards()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }
  return (
    <Section
      id="empik-offers"
      icon={<SquaresPlus />}
      title={t("offers.title")}
      points={[
        { icon: <SquaresPlus />, text: t("offers.points.variant") },
        { icon: <ExclamationCircle />, text: t("offers.points.problems") },
      ]}
      actions={
        <Button size="small" variant="secondary" isLoading={sync.isPending} onClick={() => void onSync()}>
          <ArrowPath />
          {t("offers.sync")}
        </Button>
      }
    >
      {status.shopReasons.length > 0 || noCard > 0 ? (
        <div className="flex flex-col gap-y-2 px-6 py-4">
          {status.shopReasons.map((r) => (
            <InlineTip key={r} variant="warning" label={t("offers.shopHidden")}>
              {t(`offers.inactivity.${r}`, { defaultValue: t("offers.inactivityOther", { code: r }) })}
            </InlineTip>
          ))}
          {noCard > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Text size="small" className="min-w-0 flex-1 basis-72 text-ui-fg-subtle">
                {t("offers.noCard", { count: noCard })}
              </Text>
              <Button size="small" variant="secondary" isLoading={saving} onClick={() => void onDownload()}>
                <ArrowDownTray />
                {t("offers.download")}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      <FilterBar>
        <FilterButton icon={<SquaresPlus />} label={t("offers.all")} count={counts.total} active={filter === ""} onClick={() => (setFilter(""), setOffset(0))} />
        {OFFER_STATES.map((s) => (
          <FilterButton
            key={s}
            icon={<span className="size-2 rounded-full bg-current" />}
            label={t(`offers.state.${s}`)}
            count={counts[s]}
            active={filter === s}
            attention={s === "error" && counts.error > 0}
            onClick={() => pick(s)}
          />
        ))}
        <FilterButton icon={<ExclamationCircle />} label={t("offers.noCardFilter")} count={noCard} active={filter === "no_card"} onClick={() => pick("no_card")} />
        <SearchInput value={search} onChange={(v) => (setSearch(v), setOffset(0))} placeholder={t("offers.search")} label={t("offers.search")} className="ml-auto" />
      </FilterBar>
      {list.isError ? (
        <div className="px-6 py-4">
          <InlineTip variant="error" label={t("offers.title")}>
            {errorMessage(list.error)}
          </InlineTip>
        </div>
      ) : list.isLoading ? (
        <table className="w-full"><tbody><KitSkeletonRows cols={4} rows={5} /></tbody></table>
      ) : rows.length === 0 ? (
        <EmptyState icon={q ? <MagnifyingGlass /> : <SquaresPlus />} title={q || filter ? t("list.noMatch") : t("offers.empty")} points={q || filter ? [] : [{ icon: <ArrowPath />, text: t("offers.emptyHint") }]} />
      ) : (
        rows.map((o) => (
          <div key={o.id} className="flex flex-wrap items-start justify-between gap-3 px-6 py-3">
            <div className="flex min-w-0 flex-1 basis-60 flex-col gap-y-1">
              <span className="txt-compact-small-plus truncate text-ui-fg-base" title={o.title}>
                {o.title}
              </span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-ui-fg-muted txt-compact-xsmall">
                <span className="break-all">{o.sku ?? o.variantId}</span>
                {o.ean ? <span>{t("offers.ean", { ean: o.ean })}</span> : null}
                {o.origin === "adopted" ? <ToneBadge title={t("offers.adoptedHint")}>{t("offers.adopted")}</ToneBadge> : null}
              </span>
              <OfferProblems offer={o} />
            </div>
            <div className="flex shrink-0 items-center gap-x-4">
              <div className="flex flex-col items-end gap-y-1">
                <OfferStateBadge offer={o} />
                {o.listed ? (
                  <div className="flex gap-x-3 tabular-nums text-ui-fg-subtle txt-compact-xsmall">
                    <span>{fmtMoney(o.price, lang)}</span>
                    <span>{t("offers.quantity", { count: o.quantity ?? 0 })}</span>
                  </div>
                ) : null}
              </div>
              <RowActions actions={[{ key: "open", label: t("offers.open"), icon: <ArrowUpRightOnBox />, href: `/app/products/${o.productId}` }]} />
            </div>
          </div>
        ))
      )}
      <Pager offset={offset} size={PAGE} count={list.data?.count ?? 0} onOffset={setOffset} />
    </Section>
  )
}
