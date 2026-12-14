import { useId, type SVGProps } from "react"

/**
 * The Trade Credit mark of Koda Plus: white coins on green.
 *
 * Since 14 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
export const CREDIT_COLOR = "#4CA200"

const TILE =
  "data:image/png;base64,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"

export function CreditIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `credit-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
  return (
    <svg width={width} height={height} viewBox="0 0 192 192" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...props}>
      <defs>
        <clipPath id={id}>
          <rect width="192" height="192" rx="40" />
        </clipPath>
      </defs>
      <image href={TILE} width="192" height="192" clipPath={`url(#${id})`} />
    </svg>
  )
}
