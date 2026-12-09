import { useId, type SVGProps } from "react"

/**
 * The nexo wordmark of InsERT on a white tile with a thin border, so the
 * tile stays visible on a light background.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * Subiekt nexo, InsERT and their logos are trademarks of InsERT S.A., used
 * here only to identify the ERP this integration connects to.
 */
const TILE =
  "data:image/png;base64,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"

export function SubiektIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `subiekt-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
  return (
    <svg width={width} height={height} viewBox="0 0 192 192" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...props}>
      <defs>
        <clipPath id={id}>
          <rect width="192" height="192" rx="40" />
        </clipPath>
      </defs>
      <image href={TILE} width="192" height="192" clipPath={`url(#${id})`} />
      <rect x="0.75" y="0.75" width="190.5" height="190.5" rx="39.25" fill="none" stroke="#000000" strokeOpacity="0.1" strokeWidth="1.5" />
    </svg>
  )
}
