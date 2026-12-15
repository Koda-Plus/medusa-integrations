import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ArrowPath, ArrowUpRightOnBox, ArrowUturnLeft, CheckCircle, Clock, ExclamationCircle, MagnifyingGlass, ShoppingCart, TruckFast, XCircle } from "@medusajs/icons"
import { Button, InlineTip, Text, toast, usePrompt } from "@medusajs/ui"
import { ORDER_STATES, type OrderState } from "../../modules/empik/lib/constants"
import type { OrderDto, OrderRunResult, StatusResponse } from "../../modules/empik/lib/contract"
import { errorMessage, useEmpikOrders, useOrderDecision, useSyncOrders, type OrderAction } from "./empik-api"
import { EmptyState, FilterBar, FilterButton, RowActions, SearchInput, Section, ToneBadge, useDebouncedValue, type RowAction, type Tone } from "./empik-blocks"
import { KitSkeletonRows } from "./empik-kit"
import { Pager, fmtMoney } from "./empik-ui"

const ORDER_TONE: Record<OrderState, Tone> = { new: "blue", importing: "blue", imported: "green", held: "orange", failed: "red", ignored: "grey" }

export function OrderStateBadge({ state }: { state: OrderState }) {
  const { t } = useTranslation("empik")
  return (
    <ToneBadge tone={ORDER_TONE[state]} dot>
      {t(`orders.state.${state}`)}
    </ToneBadge>
  )
}

export function EmpikStateBadge({ state }: { state: string | null }) {
  const { t } = useTranslation("empik")
  return state ? <ToneBadge>{t(`orders.empikState.${state}`, { defaultValue: state })}</ToneBadge> : null
}

/** A note of the plugin (`code|detail`) as a sentence. */
function NoteText({ note }: { note: string }) {
  const { t } = useTranslation("empik")
  const [code, ...detail] = note.split("|")
  return <>{t(`orders.note.${code}`, { detail: detail.join("|"), defaultValue: note })}</>
}

/** What Empik learned about the order, its returns, and what waits for a person. */
export function OrderWrites({ order }: { order: OrderDto }) {
  const { t } = useTranslation("empik")
  const w = order.writes ?? {}
  const s = w.shipment
  const carrier = s ? (s.carrier_code ?? s.carrier_name ?? "") : ""
  const waitsAccept = w.accept_forced && !w.accepted_at && order.empikState === "WAITING_ACCEPTANCE"
  const any = waitsAccept || s || w.cancel || w.canceled_by_empik_at || w.invoice || order.returns.length > 0 || w.attention || w.error
  if (!any) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {waitsAccept ? <ToneBadge tone="orange">{t("orders.writes.acceptQueued")}</ToneBadge> : null}
      {s ? <ToneBadge tone={s.sent_at ? "green" : "orange"}>{s.sent_at ? t("orders.writes.shipped", { carrier, tracking: s.tracking ?? "" }) : t("orders.writes.shipmentQueued")}</ToneBadge> : null}
      {w.cancel ? <ToneBadge tone={w.cancel.sent_at ? "grey" : "orange"}>{w.cancel.sent_at ? t("orders.writes.canceled") : t("orders.writes.cancelQueued")}</ToneBadge> : null}
      {w.canceled_by_empik_at ? <ToneBadge>{t("orders.writes.canceledByEmpik")}</ToneBadge> : null}
      {w.invoice ? <ToneBadge tone="green">{t("orders.writes.invoice", { name: w.invoice.file_name })}</ToneBadge> : null}
      {order.returns.map((r) => (
        <ToneBadge key={r.id} tone="purple" icon={<ArrowUturnLeft />}>
          {t("orders.return", { count: r.quantity, state: t(`orders.returnState.${r.state}`, { defaultValue: r.state }) })}
        </ToneBadge>
      ))}
      {w.attention ? (
        <Text size="xsmall" className="w-full break-words text-ui-tag-orange-text">
          <NoteText note={w.attention} />
        </Text>
      ) : w.error ? (
        <Text size="xsmall" className="w-full break-words text-ui-fg-muted">
          {t("orders.writes.error", { error: w.error })}
        </Text>
      ) : null}
    </div>
  )
}

const PAGE = 25
const DEAD = ["REFUSED", "CANCELED"]
type OrderFilter = OrderState | "waiting" | "returns" | ""

/** The decisions that make sense for the order as it stands. The server checks them again. */
function decisionsOf(o: OrderDto): OrderAction[] {
  const dead = DEAD.includes(o.empikState ?? "")
  const out: OrderAction[] = []
  if (o.state === "new" && o.empikState === "WAITING_ACCEPTANCE" && o.problems.length > 0 && !o.writes?.accept_forced) out.push("accept")
  if ((o.state === "held" || o.state === "failed" || o.state === "ignored") && !dead) out.push("retry")
  if ((o.state === "new" || o.state === "held" || o.state === "failed") && !o.medusaOrderId) out.push("ignore")
  if (o.state === "imported" && o.writes?.attention) out.push("resume")
  return out
}

const ICONS: Record<OrderAction, RowAction["icon"]> = { accept: <CheckCircle />, retry: <ArrowPath />, ignore: <XCircle />, resume: <TruckFast /> }

function runToast(r: OrderRunResult, t: (k: string, o?: Record<string, unknown>) => string) {
  if (r.status === "skipped") toast.info(t("orders.running"))
  else if (r.status === "failed") toast.error(t("orders.failed", { error: r.error }))
  else {
    const text = t("orders.ran", { read: r.read, accepted: r.accepted, imported: r.imported, held: r.held, failed: r.failed, sent: r.sent })
    if (r.errors.length > 0) toast.warning(text, { description: r.errors[0] })
    else toast.success(text)
  }
}

/** Empik orders: what waits for a decision, their import into Medusa and what Empik learned back. */
export function OrdersSection({ status }: { status: StatusResponse }) {
  const { t, i18n } = useTranslation("empik")
  const lang = i18n.language || "en"
  const [filter, setFilter] = useState<OrderFilter>("")
  const [search, setSearch] = useState("")
  const [offset, setOffset] = useState(0)
  const q = useDebouncedValue(search, 300)
  const list = useEmpikOrders({ filter, q, limit: PAGE, offset })
  const sync = useSyncOrders()
  const decide = useOrderDecision()
  const prompt = usePrompt()
  const rows: OrderDto[] = list.data?.orders ?? []
  const { orders: counts, waiting, returns } = status.counts
  const pick = (f: OrderFilter) => (setFilter(filter === f ? "" : f), setOffset(0))
  const onSync = async () => {
    try {
      runToast(await sync.mutateAsync(), (k, o) => t(k, o))
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  const run = async (o: OrderDto, action: OrderAction) => {
    if (action !== "resume") {
      const ok = await prompt({
        title: t(`orders.confirm.${action}.title`, { id: o.empikOrderId }),
        description: t(`orders.confirm.${action}.text`),
        confirmText: t(`orders.action.${action}`),
        cancelText: t("actions.cancel"),
        variant: "confirmation",
      })
      if (!ok) return
    }
    try {
      await decide.mutateAsync({ id: o.id, action })
      toast.success(t(`orders.done.${action}`))
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Section
      id="empik-orders"
      icon={<ShoppingCart />}
      title={t("orders.title")}
      points={[
        { icon: <ShoppingCart />, text: t("orders.points.once") },
        { icon: <TruckFast />, text: t("orders.points.back") },
      ]}
      actions={
        <Button size="small" variant="secondary" isLoading={sync.isPending} onClick={() => void onSync()}>
          <ArrowPath />
          {t("orders.sync")}
        </Button>
      }
    >
      <FilterBar>
        <FilterButton icon={<ShoppingCart />} label={t("orders.all")} count={counts.total} active={filter === ""} onClick={() => (setFilter(""), setOffset(0))} />
        <FilterButton icon={<Clock />} label={t("orders.waiting")} count={waiting} active={filter === "waiting"} attention={waiting > 0} onClick={() => pick("waiting")} />
        {ORDER_STATES.filter((s) => s !== "importing").map((s) => (
          <FilterButton key={s} icon={<span className="size-2 rounded-full bg-current" />} label={t(`orders.state.${s}`)} count={counts[s]} active={filter === s} onClick={() => pick(s)} />
        ))}
        <FilterButton icon={<ArrowUturnLeft />} label={t("orders.returns")} count={returns} active={filter === "returns"} onClick={() => pick("returns")} />
        <SearchInput value={search} onChange={(v) => (setSearch(v), setOffset(0))} placeholder={t("orders.search")} label={t("orders.search")} className="ml-auto" />
      </FilterBar>
      {list.isError ? (
        <div className="px-6 py-4">
          <InlineTip variant="error" label={t("orders.title")}>
            {errorMessage(list.error)}
          </InlineTip>
        </div>
      ) : list.isLoading ? (
        <table className="w-full"><tbody><KitSkeletonRows cols={4} rows={5} /></tbody></table>
      ) : rows.length === 0 ? (
        <EmptyState icon={q ? <MagnifyingGlass /> : <ShoppingCart />} title={q || filter ? t("list.noMatch") : t("orders.empty")} points={q || filter ? [] : [{ icon: <ArrowPath />, text: t("orders.emptyHint") }]} />
      ) : (
        rows.map((o) => {
          const decisions = decisionsOf(o)
          const main = decisions.find((a) => a === "accept" || (a === "retry" && o.state === "held"))
          return (
            <div key={o.id} className="flex flex-wrap items-start justify-between gap-3 px-6 py-3">
              <div className="flex min-w-0 flex-1 basis-60 flex-col gap-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-all font-mono txt-compact-small-plus text-ui-fg-base">{o.empikOrderId}</span>
                  <EmpikStateBadge state={o.empikState} />
                  {o.delivery?.cod ? <ToneBadge tone="orange">{t("orders.cod")}</ToneBadge> : null}
                </div>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {o.lines.map((l) => `${l.quantity} x ${l.name}`).join(", ") || t("orders.noLines")}
                </Text>
                {o.delivery?.name || o.shipBy ? (
                  <Text size="xsmall" className="text-ui-fg-muted">
                    {[o.delivery?.name, o.delivery?.point, o.shipBy && o.state !== "ignored" && !DEAD.includes(o.empikState ?? "") && !o.writes?.shipment?.sent_at ? t("orders.shipBy", { date: new Date(o.shipBy).toLocaleString(lang, { dateStyle: "short", timeStyle: "short" }) }) : null].filter(Boolean).join(", ")}
                  </Text>
                ) : null}
                {o.problems.map((p) => (
                  <span key={p} className="flex items-start gap-x-1.5 text-ui-fg-subtle txt-compact-xsmall">
                    <ExclamationCircle className="mt-px size-3.5 shrink-0 text-ui-tag-orange-icon" />
                    {t(`orders.problem.${p}`, { defaultValue: p })}
                  </span>
                ))}
                {o.lastError && o.state !== "imported" ? (
                  <Text size="xsmall" className="break-words text-ui-fg-muted">
                    {o.lastError}
                  </Text>
                ) : null}
                <OrderWrites order={o} />
                {main ? (
                  <div className="pt-1">
                    <Button size="small" variant="secondary" disabled={decide.isPending} onClick={() => void run(o, main)}>
                      {ICONS[main]}
                      {t(`orders.action.${main}`)}
                    </Button>
                  </div>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-x-4">
                <div className="flex flex-col items-end gap-y-1">
                  <OrderStateBadge state={o.state} />
                  <div className="flex gap-x-3 tabular-nums text-ui-fg-subtle txt-compact-xsmall">
                    <span>{fmtMoney(o.total, lang)}</span>
                    {o.orderedAt ? <span>{new Date(o.orderedAt).toLocaleDateString(lang)}</span> : null}
                  </div>
                </div>
                <RowActions
                  actions={[
                    ...decisions.filter((a) => a !== main).map((a) => ({ key: a, label: t(`orders.action.${a}`), icon: ICONS[a], loading: decide.isPending, onClick: () => void run(o, a) })),
                    { key: "open", label: t("orders.open"), icon: <ArrowUpRightOnBox />, hidden: !o.medusaOrderId, href: `/app/orders/${o.medusaOrderId}` },
                  ]}
                />
              </div>
            </div>
          )
        })
      )}
      <Pager offset={offset} size={PAGE} count={list.data?.count ?? 0} onOffset={setOffset} />
    </Section>
  )
}
