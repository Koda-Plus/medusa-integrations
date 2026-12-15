import { useTranslation } from "react-i18next"
import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminProduct, DetailWidgetProps } from "@medusajs/framework/types"
import { ArrowPath, ArrowUpRightOnBox, SquaresPlus } from "@medusajs/icons"
import { Heading, Text } from "@medusajs/ui"
import { errorMessage, useProductEmpik } from "../lib/empik-api"
import { EmptyState, RowActions } from "../lib/empik-blocks"
import { OfferProblems, OfferStateBadge } from "../lib/empik-catalog"
import { EmpikIcon } from "../lib/empik-icon"
import { KitLoading, WidgetFrame } from "../lib/empik-kit"
import { fmtMoney } from "../lib/empik-ui"

const SHOWN = 10

/**
 * Product page, side column: the Empik offer of every variant, with the
 * price and quantity Empik has and what keeps it off Empik or hidden there.
 */
const EmpikProductWidget = ({ data }: DetailWidgetProps<AdminProduct>) => {
  const { t, i18n } = useTranslation("empik")
  const lang = i18n.language || "en"
  const q = useProductEmpik(data.id)
  const rows = q.data?.offers ?? []

  const header = (
    <div className="flex items-center justify-between gap-x-2 px-6 py-4">
      <div className="flex min-w-0 items-center gap-x-2">
        <EmpikIcon width={18} height={18} className="shrink-0" />
        <Heading level="h2">{t("widget.title")}</Heading>
      </div>
      <RowActions actions={[{ key: "page", label: t("widget.more"), icon: <ArrowUpRightOnBox />, href: "/app/empik" }]} />
    </div>
  )

  return (
    <WidgetFrame header={header}>
      {q.isLoading ? (
        <KitLoading className="min-h-0 py-4" />
      ) : q.isError ? (
        <div className="px-6 py-3">
          <Text size="xsmall" className="text-ui-fg-muted">
            {errorMessage(q.error)}
          </Text>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState compact icon={<SquaresPlus />} title={t("widget.empty")} points={[{ icon: <ArrowPath />, text: t("widget.emptyHint") }]} />
      ) : (
        <>
          {rows.slice(0, SHOWN).map((o) => (
            <div key={o.id} className="flex flex-col gap-y-1.5 px-6 py-3">
              <div className="flex items-start justify-between gap-x-3">
                <div className="flex min-w-0 flex-col gap-y-1">
                  <span className="txt-compact-small-plus truncate text-ui-fg-base" title={o.title}>
                    {o.title}
                  </span>
                  <span className="break-all font-mono text-ui-fg-muted txt-compact-xsmall">{o.sku ?? o.variantId}</span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-y-1">
                  <OfferStateBadge offer={o} />
                  {o.listed ? (
                    <Text size="xsmall" className="tabular-nums text-ui-fg-subtle">
                      {fmtMoney(o.price, lang)}, {t("offers.quantity", { count: o.quantity ?? 0 })}
                    </Text>
                  ) : null}
                </div>
              </div>
              <OfferProblems offer={o} />
            </div>
          ))}
          {rows.length > SHOWN ? (
            <div className="px-6 py-3">
              <Text size="xsmall" className="text-ui-fg-muted">
                {t("widget.rest", { count: rows.length - SHOWN })}
              </Text>
            </div>
          ) : null}
        </>
      )}
    </WidgetFrame>
  )
}

export const config = defineWidgetConfig({
  zone: "product.details.side.after",
})

export default EmpikProductWidget
