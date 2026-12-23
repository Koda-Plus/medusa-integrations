import { useState } from "react"
import { useTranslation } from "react-i18next"
import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminProduct, DetailWidgetProps } from "@medusajs/framework/types"
import { ArrowUpTray, Photo, Plus } from "@medusajs/icons"
import { Button, Heading, Text, toast } from "@medusajs/ui"
import { addToProduct, errorText, useBunnyProduct, useBunnyRefresh, useBunnyStatus } from "../lib/bunny-api"
import { EmptyState } from "../lib/bunny-blocks"
import { BunnyIcon } from "../lib/bunny-icon"
import { KitLoading, WidgetFrame, hostable } from "../lib/bunny-kit"
import { PhotoBadges, PhotoStrip, useMove } from "../lib/bunny-photos"
import { PhotoPicker } from "../lib/bunny-picker"

/** Product page, side column: where the product's photos live, with "Add from Bunny" and "Move to Bunny". A host embeds it as the tab `bunny.product`. */
const BunnyProductCard = ({ data, embedded }: DetailWidgetProps<AdminProduct> & { embedded?: boolean }) => {
  const { t } = useTranslation("bunny")
  const status = useBunnyStatus()
  const configured = Boolean(status.data?.configured)
  const q = useBunnyProduct(data?.id, configured)
  const refresh = useBunnyRefresh()
  const { move, busy } = useMove()
  const [picking, setPicking] = useState(false)
  const [adding, setAdding] = useState(false)
  if (!configured) return embedded && status.isLoading ? <KitLoading /> : null
  const p = q.data

  const add = async (keys: string[]) => {
    setAdding(true)
    try {
      const r = await addToProduct(data.id, keys)
      if (r.added) toast.success(t("picker.added", { count: r.added }), r.demo ? { description: t("picker.demo") } : undefined)
      else toast.info(t("picker.already"))
      setPicking(false)
      await refresh(data.id)
    } catch (err) {
      toast.error(errorText(err, t))
    } finally {
      setAdding(false)
    }
  }

  return (
    <WidgetFrame
      embedded={embedded}
      header={
        <div className="flex items-center justify-between gap-x-2 px-6 py-4">
          <div className="flex min-w-0 items-center gap-x-2">
            <BunnyIcon width={18} height={18} />
            <Heading level="h2">{t("widget.title")}</Heading>
          </div>
          <a href="/app/bunny" className="txt-compact-small shrink-0 text-ui-fg-interactive hover:text-ui-fg-interactive-hover">
            {t("widget.open")}
          </a>
        </div>
      }
    >
      {q.isError ? (
        <Text size="small" className="px-6 py-4 text-ui-fg-subtle">
          {errorText(q.error, t)}
        </Text>
      ) : !p ? (
        <KitLoading />
      ) : (
        <div className="flex flex-col gap-y-3 px-6 py-4">
          {p.photos.length ? (
            <>
              <PhotoBadges product={p} />
              <PhotoStrip photos={p.photos} />
            </>
          ) : (
            <EmptyState compact icon={<Photo />} title={t("widget.none")} />
          )}
          <div className="flex flex-wrap gap-2">
            {p.counts.outside ? (
              <Button size="small" variant="secondary" isLoading={busy === p.id} onClick={() => void move(p.id)}>
                <ArrowUpTray />
                {t("actions.move")}
              </Button>
            ) : null}
            <Button size="small" variant="secondary" onClick={() => setPicking(true)}>
              <Plus />
              {t("actions.add")}
            </Button>
          </div>
        </div>
      )}
      <PhotoPicker open={picking} onOpenChange={setPicking} onPick={(keys) => void add(keys)} busy={adding} />
    </WidgetFrame>
  )
}

export const config = defineWidgetConfig({
  zone: "product.details.side.after",
})

export default hostable({ id: "bunny.product", ns: "bunny", zone: "product.details", name: "Bunny", order: 80, Icon: BunnyIcon }, BunnyProductCard)
