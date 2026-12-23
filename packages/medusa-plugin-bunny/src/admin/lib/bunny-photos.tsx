import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { ArrowUpTray, CheckCircle, ExclamationCircle, GlobeEurope, Link, Photo, ShoppingBag, XCircle } from "@medusajs/icons"
import { Button, InlineTip, Text, clx, toast, usePrompt } from "@medusajs/ui"
import type { MoveResponse, OverviewResponse, PhotoDto, PhotosFilter, ProductPhotosDto, StatusResponse } from "../../modules/bunny/lib/contract"
import { errorText, moveProduct, useBunnyProduct, useBunnyProducts, useBunnyRefresh } from "./bunny-api"
import { EmptyState, FilterBar, FilterButton, RowActions, Section, ToneBadge } from "./bunny-blocks"
import { KitFetchingBar, KitLoading, kitFetch } from "./bunny-kit"
import { Pages, Thumb, bytes, useLocale } from "./bunny-ui"
import type { ProductsResponse } from "../../modules/bunny/lib/contract"

const PAGE = 12

/** Moves one product and says how it went. */
export function useMove() {
  const { t } = useTranslation("bunny")
  const refresh = useBunnyRefresh()
  const [busy, setBusy] = useState<string | null>(null)
  const report = (r: MoveResponse) => {
    if (r.moved) toast.success(t("photos.moved", { count: r.moved }), r.demo ? { description: t("photos.movedDemo") } : undefined)
    if (r.failed.length) toast.error(t("photos.failed", { count: r.failed.length, message: r.failed[0].message }))
  }
  const move = async (id: string) => {
    setBusy(id)
    try {
      report(await moveProduct(id))
    } catch (err) {
      toast.error(errorText(err, t))
    } finally {
      setBusy(null)
      await refresh(id)
    }
  }
  return { move, busy }
}

function photoTone(p: PhotoDto): { key: "missing" | "heavy" | "outside" | "left" | "bunny"; tone: "red" | "orange" | "blue" | "grey" | "green" } {
  if (p.missing) return { key: "missing", tone: "red" }
  if (p.heavy) return { key: "heavy", tone: "orange" }
  if (p.place === "outside") return { key: "outside", tone: "blue" }
  if (p.place === "left") return { key: "left", tone: "grey" }
  return { key: "bunny", tone: "green" }
}

const FRAME: Record<"red" | "orange" | "blue" | "grey" | "green", string> = {
  red: "outline outline-2 outline-offset-1 outline-ui-tag-red-icon",
  orange: "outline outline-2 outline-offset-1 outline-ui-tag-orange-icon",
  blue: "outline outline-2 outline-offset-1 outline-ui-tag-blue-icon",
  grey: "",
  green: "",
}

/** The product's photos in a row; a coloured frame marks the ones that need a look. */
export function PhotoStrip({ photos, max = 8 }: { photos: PhotoDto[]; max?: number }) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  return (
    <span className="flex flex-wrap items-center gap-2">
      {photos.slice(0, max).map((p, i) => {
        const s = photoTone(p)
        return (
          <span key={i} title={[t(`photos.state.${s.key}`), p.place === "bunny" ? null : p.host, p.size ? bytes(p.size, locale) : null].filter(Boolean).join(", ")}>
            <Thumb src={p.thumb} label={t(`photos.state.${s.key}`)} className={clx("size-12", FRAME[s.tone])} />
          </span>
        )
      })}
      {photos.length > max ? (
        <Text size="xsmall" className="text-ui-fg-muted">
          {t("files.more", { count: photos.length - max })}
        </Text>
      ) : null}
    </span>
  )
}

export function PhotoBadges({ product }: { product: ProductPhotosDto }) {
  const { t } = useTranslation("bunny")
  const c = product.counts
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {c.missing ? <ToneBadge tone="red">{`${t("photos.state.missing")}: ${c.missing}`}</ToneBadge> : null}
      {c.heavy ? <ToneBadge tone="orange">{`${t("photos.state.heavy")}: ${c.heavy}`}</ToneBadge> : null}
      {c.outside ? <ToneBadge tone="blue">{`${t("photos.state.outside")}: ${c.outside}`}</ToneBadge> : null}
      {!c.missing && !c.heavy && !c.outside && c.photos ? <ToneBadge tone="green">{t("widget.good", { bunny: c.bunny, photos: c.photos })}</ToneBadge> : null}
    </span>
  )
}

function Row({ product, onMove, busy, disabled }: { product: ProductPhotosDto; onMove: () => void; busy: boolean; disabled: boolean }) {
  const { t } = useTranslation("bunny")
  const hosts = [...new Set(product.photos.filter((p) => p.place === "outside").map((p) => p.host))]
  return (
    <div className="flex flex-col gap-3 px-6 py-4 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 flex-1 flex-col gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <a href={`/app/products/${product.id}`} className="txt-compact-small-plus min-w-0 truncate text-ui-fg-base hover:text-ui-fg-interactive">
            {product.title}
          </a>
          <PhotoBadges product={product} />
        </div>
        <PhotoStrip photos={product.photos} />
        {hosts.length ? (
          <Text size="xsmall" className="truncate text-ui-fg-muted">
            {t("photos.from", { hosts: hosts.join(", ") })}
          </Text>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {product.counts.outside ? (
          <Button size="small" variant="secondary" isLoading={busy} disabled={disabled} onClick={onMove}>
            <ArrowUpTray />
            {t("actions.move")}
          </Button>
        ) : null}
        <RowActions actions={[{ key: "product", label: t("actions.product"), icon: <ShoppingBag />, href: `/app/products/${product.id}` }]} />
      </div>
    </div>
  )
}

/** Products whose photos need a look, or one product when the page was opened for it (`?product=`). */
export function PhotosSection({
  status,
  overview,
  filter,
  onFilter,
  productId,
  onAll,
}: {
  status: StatusResponse
  overview: OverviewResponse
  filter: PhotosFilter | null
  onFilter: (f: PhotosFilter | null) => void
  productId: string | null
  onAll: () => void
}) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  const prompt = usePrompt()
  const refresh = useBunnyRefresh()
  const totals = overview.photos
  /* Opens on the worst thing there is to see. */
  const shown: PhotosFilter = filter ?? (totals.missing ? "missing" : totals.outside ? "outside" : "heavy")
  const [offset, setOffset] = useState(0)
  useEffect(() => setOffset(0), [shown])
  const list = useBunnyProducts(productId ? null : shown, offset, PAGE)
  const one = useBunnyProduct(productId)
  const { move, busy } = useMove()
  const [run, setRun] = useState<{ done: number; total: number } | null>(null)
  const products = productId ? (one.data ? [one.data] : []) : (list.data?.products ?? [])
  const query = productId ? one : list
  const counts: Record<PhotosFilter, number> = { outside: totals.outside, missing: totals.missing, heavy: totals.heavy }

  const moveAll = async () => {
    const yes = await prompt({ title: t("photos.confirm.title", { count: totals.productsOutside }), description: t("photos.confirm.text"), confirmText: t("actions.moveAll"), cancelText: t("actions.cancel"), variant: "confirmation" })
    if (!yes) return
    let moved = 0
    let demo = false
    const failed: MoveResponse["failed"] = []
    /* The list is read once: a product whose photos cannot be copied would come back forever. */
    const ids: string[] = []
    try {
      for (let skip = 0; ; skip += 100) {
        const page = await kitFetch<ProductsResponse>(`/admin/bunny/products?state=outside&limit=100&offset=${skip}`)
        ids.push(...page.products.map((p) => p.id))
        if (!page.products.length || ids.length >= page.count) break
      }
      for (const [i, id] of ids.entries()) {
        setRun({ done: i + 1, total: ids.length })
        const r = await moveProduct(id)
        moved += r.moved
        demo = r.demo
        failed.push(...r.failed)
      }
    } catch (err) {
      toast.error(errorText(err, t))
    }
    setRun(null)
    if (moved) toast.success(t("photos.moved", { count: moved }), demo ? { description: t("photos.movedDemo") } : undefined)
    if (failed.length) toast.error(t("photos.failed", { count: failed.length, message: failed[0].message }))
    await refresh("all")
  }

  return (
    <Section
      id="bunny-photos"
      icon={<Photo />}
      title={t("photos.title")}
      points={[
        { icon: <Link />, text: t("photos.points.copy") },
        { icon: <CheckCircle />, text: t("photos.points.order") },
        { icon: <ExclamationCircle />, text: t("photos.points.weight", { size: bytes(status.options.heavyBytes, locale) }) },
      ]}
      actions={
        productId ? (
          <Button size="small" variant="secondary" onClick={onAll}>
            {t("actions.showAll")}
          </Button>
        ) : totals.productsOutside > 1 ? (
          <Button size="small" variant="secondary" isLoading={Boolean(run)} onClick={() => void moveAll()}>
            <ArrowUpTray />
            {run ? t("photos.moving", run) : t("actions.moveAll")}
          </Button>
        ) : null
      }
    >
      {productId ? null : (
        <FilterBar>
          <FilterButton icon={<GlobeEurope />} label={t("photos.filter.outside")} count={counts.outside} active={shown === "outside"} onClick={() => onFilter("outside")} />
          <FilterButton icon={<XCircle />} label={t("photos.filter.missing")} count={counts.missing} attention active={shown === "missing"} onClick={() => onFilter("missing")} />
          <FilterButton icon={<ExclamationCircle />} label={t("photos.filter.heavy")} count={counts.heavy} attention active={shown === "heavy"} onClick={() => onFilter("heavy")} />
        </FilterBar>
      )}
      <KitFetchingBar active={query.isFetching && Boolean(query.data)} />
      {query.isError ? (
        <div className="px-6 py-4">
          <InlineTip variant="error" label={t("photos.title")}>
            {t("error", { message: errorText(query.error, t) })}
          </InlineTip>
        </div>
      ) : !query.data ? (
        <KitLoading label={t("loading")} />
      ) : products.length ? (
        products.map((p) => <Row key={p.id} product={p} onMove={() => void move(p.id)} busy={busy === p.id} disabled={Boolean(busy || run)} />)
      ) : (
        <EmptyState compact icon={<CheckCircle />} title={t(!totals.outside && !totals.missing && !totals.heavy ? "photos.allGood" : `photos.none.${shown}`)} />
      )}
      {!productId && list.data ? <Pages offset={list.data.offset} limit={list.data.limit} total={list.data.count} onChange={setOffset} /> : null}
    </Section>
  )
}

