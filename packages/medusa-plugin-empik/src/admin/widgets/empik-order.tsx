import { useRef } from "react"
import { useTranslation } from "react-i18next"
import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminOrder, DetailWidgetProps } from "@medusajs/framework/types"
import { ArrowUpRightOnBox, ArrowUpTray } from "@medusajs/icons"
import { Button, Heading, Text, toast } from "@medusajs/ui"
import { errorMessage, useEmpikStatus, useMedusaOrderEmpik, useSendInvoice } from "../lib/empik-api"
import { RowActions } from "../lib/empik-blocks"
import { EmpikIcon } from "../lib/empik-icon"
import { KitLoading, WidgetFrame } from "../lib/empik-kit"
import { EmpikStateBadge, OrderStateBadge, OrderWrites } from "../lib/empik-orders"

/** The file limit of the invoice route, the same as `LIMITS.invoiceBytes`. */
const MAX_BYTES = 8 * 1024 * 1024

/**
 * Order page, side column, only for orders imported from Empik: the Empik
 * order id and state, what Empik learned, its returns, and the invoice for
 * the buyer.
 */
const EmpikOrderWidget = ({ data }: DetailWidgetProps<AdminOrder>) => {
  const { t } = useTranslation("empik")
  const fromEmpik = typeof data.metadata?.marketplace_order_ref === "string" && data.metadata.marketplace_order_ref.startsWith("empik:")
  const q = useMedusaOrderEmpik(data.id, fromEmpik)
  if (!fromEmpik) return null
  const order = q.data?.orders.find((o) => o.medusaOrderId === data.id) ?? null

  const header = (
    <div className="flex items-center justify-between gap-x-2 px-6 py-4">
      <div className="flex min-w-0 items-center gap-x-2">
        <EmpikIcon width={18} height={18} className="shrink-0" />
        <Heading level="h2">{t("orderWidget.title")}</Heading>
      </div>
      <RowActions actions={[{ key: "page", label: t("widget.more"), icon: <ArrowUpRightOnBox />, href: "/app/empik" }]} />
    </div>
  )

  return (
    <WidgetFrame header={header}>
      {q.isLoading ? (
        <KitLoading className="min-h-0 py-4" />
      ) : !order ? (
        <div className="px-6 py-3">
          <Text size="xsmall" className="text-ui-fg-muted">
            {q.isError ? errorMessage(q.error) : t("orderWidget.missing")}
          </Text>
        </div>
      ) : (
        <div className="flex flex-col gap-y-2 px-6 py-3">
          <div className="flex items-start justify-between gap-x-3">
            <span className="min-w-0 break-all font-mono txt-compact-small text-ui-fg-base">{order.empikOrderId}</span>
            <OrderStateBadge state={order.state} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <EmpikStateBadge state={order.empikState} />
            {order.delivery?.name ? (
              <Text size="xsmall" className="text-ui-fg-subtle">
                {[order.delivery.name, order.delivery.point].filter(Boolean).join(", ")}
              </Text>
            ) : null}
          </div>
          <OrderWrites order={order} />
          {order.state === "imported" ? <InvoiceButton id={order.id} /> : null}
        </div>
      )}
    </WidgetFrame>
  )
}

function InvoiceButton({ id }: { id: string }) {
  const { t } = useTranslation("empik")
  const input = useRef<HTMLInputElement>(null)
  const status = useEmpikStatus()
  const send = useSendInvoice()
  const ready = Boolean(status.data?.writers.some((w) => w.key === "documents" && w.effective))
  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_BYTES) {
      toast.error(t("orderWidget.invoiceTooBig"))
      return
    }
    try {
      const r = await send.mutateAsync({ id, file })
      toast.success(t(r.already ? "orderWidget.invoiceAlready" : "orderWidget.invoiceSent", { name: r.fileName }))
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <div className="flex flex-col items-start gap-y-1 pt-1">
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        aria-label={t("orderWidget.invoice")}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          void onFile(file)
        }}
      />
      <Button size="small" variant="secondary" disabled={!ready} isLoading={send.isPending} onClick={() => input.current?.click()}>
        <ArrowUpTray />
        {t("orderWidget.invoice")}
      </Button>
      {status.data && !ready ? (
        <Text size="xsmall" className="text-ui-fg-muted">
          {t("orderWidget.invoiceOff")}
        </Text>
      ) : null}
    </div>
  )
}

export const config = defineWidgetConfig({
  zone: "order.details.side.after",
})

export default EmpikOrderWidget
