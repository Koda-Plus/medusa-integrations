import { useId, type SVGProps } from "react"
import { clx } from "@medusajs/ui"

/**
 * The DPD cube in white on DPD red #DC0032.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * DPD and the DPD logo are trademarks of their owner, used here only to
 * identify the carrier this integration connects to.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAA79JREFUeAHtWk1PE0EYfsuHaAyxgDFSv+CCJ4PoxSP8ABI5wkW8lJtC4E6524hHelEucFTTH0C9edBA4kWNifiFSoS2VIIUFOfZZE073bqzszOzyXafS5uy7M6z7/O+78wzE3tH146ogdBEDYaIcNgREQ47jBM+dXeMevM5uvQ+SycGr5NpxEy1JZA78zBFLT2Jqt9Lj7KUn8vQwfoGmYB2wiDaMTvhGk1TxLURRiQRUa+y3U5l6OdiVhtx5YSb4u1WROOToySLQ0Z2m0UbUVcNZYRBFAUJRPFdBXQQV0IYRDtTSWVEeYD45u0U7eVekl/4Ilyv8uqCisImRVi08uqCH+KeCLdd7aOu+zOBEeVRmF+mnQdLnogLEwbJs4/T2vJUFsjvryMzVF57I3S98NQSBePTwBiVFtW3Clns5V7Qt5FpYbKAVA5D2oi2qWLFw0/V9lWl28eHqXM2aYz4n0KJiixnkbv4LoPmO9Sdcruog/XYZpa7B6/Xq34vr72l3afPKBYjOn7jCunE7pMcfWe5is+jX+Wqv6G+nLw5RPvPX7neRyiHEUFIGD23lYsm5PVjMk0feoetwagG8nRjKGnlKl+N7XElVjLU1t8ndD9P62FI+CJbx6IH89UaxDEo5Nahgok/JLs1dY+RnajJVXu+fmF1iUV2kLxAygDANBIPwwvggUkBop2fW5DOM+Qp7oFc5QGCeLbsVFba8bCXf+dXl2tkDmCZ57WN4QV9Hhi1UoR/WchTSNdvd/Bt8aBFQeb18ntzPGWREJE5SO6zQlg1QBZFzO5AVsUMT5mnBXknVhYcZQ4SkKhbfoNc5UvDKgzel5+1dc0zSCFsmWOQTsUE+f2FFaF6MgdhvLSu+WnrHqfZp+qprBbX0q2NQeaIuNNMCf8bZ5HVNZnRatNWtjEeII5KbhpGfGm0EEjUKb9Nw5gRb+d3a0ALDhvRVkvYEREOOyLCYUdEOOyICDtB1rkwid9FsTEKES4yq0WHQacKMPp2HOwgJwgRVm3QqQKUhzHB6BPdX/KUw5UGXdDAGDAWr5vlUkULBp31sAD2mSDfj+zZGINMbZGu0rZzYUrmeAYMeS/ydYLvtuTVh27p6f73/Vj/ZdfrcU/cG5Zv4EceeGCRD3ej/db/nQ1UfJhzbrYrrtuaSis9wqTlnJbf7VTYuthmURFRHlpP4nndTrXlWxDsqTLQfvRQVObYT5KtvF5g7HApiJ9jJjsfbbQZnMjRIV8nGCNsw5Y5ipZu+TrBOOGgES0Pw46IcNjRcIT/AoMg/XVwvMM1AAAAAElFTkSuQmCC"

/** The plain tile: the sidebar entry, the card registry, the page header. */
export function DpdIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `dpd-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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

/** `page`: 28 px for the page header; `card`: 20 px for the order card. */
export function DpdMark({ size = "page", className }: { size?: "page" | "card"; className?: string }) {
  const px = size === "page" ? 30 : 20
  return <DpdIcon width={px} height={px} className={clx("shrink-0", size === "page" ? "rounded-lg" : "rounded-md", className)} />
}
