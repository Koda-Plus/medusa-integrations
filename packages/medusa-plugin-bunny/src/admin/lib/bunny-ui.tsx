import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { DocumentText, PlaySolid, Photo, Swatch } from "@medusajs/icons"
import { Button, Text, clx } from "@medusajs/ui"
import type { TrafficResponse } from "../../modules/bunny/lib/contract"
import type { FileKind } from "../../modules/bunny/lib/names"

export function useLocale(): string {
  const { i18n } = useTranslation()
  return String(i18n?.language ?? "en").startsWith("pl") ? "pl-PL" : "en-GB"
}

/** 940 B, 320 KB, 1.4 MB, 12 GB. */
export function bytes(value: number, locale: string): string {
  const units = ["B", "KB", "MB", "GB", "TB"]
  let n = value
  let unit = 0
  while (n >= 1024 && unit < units.length - 1) {
    n /= 1024
    unit += 1
  }
  return `${n.toLocaleString(locale, { maximumFractionDigits: unit > 1 && n < 100 ? 1 : 0 })} ${units[unit]}`
}

export const count = (value: number, locale: string): string => value.toLocaleString(locale)

export function day(iso: string | null, locale: string, short = false): string {
  if (!iso) return ""
  return new Date(iso).toLocaleDateString(locale, short ? { day: "numeric", month: "short", timeZone: "UTC" } : { day: "numeric", month: "short", year: "numeric" })
}

const KIND_ICON: Record<FileKind, ReactNode> = { image: <Photo />, document: <DocumentText />, video: <PlaySolid />, other: <Swatch /> }

/** A picture that fits its box; the kind's icon when there is none or it does not load. */
export function Thumb({ src, kind = "image", className, label }: { src: string | null; kind?: FileKind; className?: string; label?: string }) {
  const [broken, setBroken] = useState<string | null>(null)
  const show = src && broken !== src
  return (
    <span className={clx("flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-ui-border-base bg-ui-bg-component text-ui-fg-muted", className)}>
      {show ? <img src={src} alt={label ?? ""} loading="lazy" decoding="async" className="size-full object-cover" onError={() => setBroken(src)} /> : KIND_ICON[kind]}
    </span>
  )
}

type Measure = "bytes" | "requests"

/**
 * Thirty days of traffic as bars, one measure at a time: megabytes and
 * requests do not share a scale. The column under the pointer names its day;
 * a screen reader gets the same numbers as a table.
 */
export function TrafficChart({ traffic }: { traffic: TrafficResponse }) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  const [measure, setMeasure] = useState<Measure>("bytes")
  const [at, setAt] = useState<number | null>(null)
  const show = (n: number) => (measure === "bytes" ? bytes(n, locale) : count(n, locale))
  const days = traffic.days
  const top = Math.max(1, ...days.map((d) => d[measure]))
  const active = at === null ? null : days[at]
  return (
    <div className="flex flex-col gap-y-3 px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text size="small" className="text-ui-fg-subtle">
          {active ? `${day(`${active.day}T00:00:00Z`, locale, true)}: ${show(active[measure])}` : t("traffic.max", { value: show(top) })}
        </Text>
        <div className="flex gap-1.5">
          {(["bytes", "requests"] as const).map((m) => (
            <Button key={m} size="small" variant={measure === m ? "primary" : "secondary"} aria-pressed={measure === m} onClick={() => setMeasure(m)}>
              {t(`traffic.${m}`)}
            </Button>
          ))}
        </div>
      </div>
      <div aria-hidden className="flex h-28 items-stretch gap-0.5 border-b border-ui-border-base" onMouseLeave={() => setAt(null)}>
        {days.map((d, i) => (
          <div key={d.day} className="flex min-w-0 flex-1 items-end" onMouseEnter={() => setAt(i)} onTouchStart={() => setAt(i)}>
            <span className={clx("mx-auto block w-full max-w-6 rounded-t bg-ui-tag-blue-icon", at !== null && at !== i && "opacity-40")} style={{ height: `${Math.max(d[measure] ? 2 : 0, (d[measure] / top) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div aria-hidden className="txt-compact-xsmall flex justify-between text-ui-fg-muted">
        {[days[0], days[Math.floor(days.length / 2)], days[days.length - 1]].filter(Boolean).map((d, i) => (
          <span key={i}>{day(`${d.day}T00:00:00Z`, locale, true)}</span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{t("traffic.title")}</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <th scope="row">{d.day}</th>
              <td>{bytes(d.bytes, locale)}</td>
              <td>{count(d.requests, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Previous and next under a list that has more than one page. */
export function Pages({ offset, limit, total, onChange }: { offset: number; limit: number; total: number; onChange: (offset: number) => void }) {
  const { t } = useTranslation("bunny")
  if (total <= limit) return null
  return (
    <div className="flex items-center justify-between gap-2 px-6 py-3">
      <Text size="small" className="text-ui-fg-subtle">
        {t("pages.range", { from: offset + 1, to: Math.min(total, offset + limit), total })}
      </Text>
      <div className="flex gap-1.5">
        <Button size="small" variant="secondary" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
          {t("pages.previous")}
        </Button>
        <Button size="small" variant="secondary" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>
          {t("pages.next")}
        </Button>
      </div>
    </div>
  )
}
