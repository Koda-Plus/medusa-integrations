import { useId, type SVGProps } from "react"

/**
 * The Base "b." in white on Base blue #2F7DFF.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * BaseLinker, Base and their logos are trademarks of their owner, used here
 * only to identify the service this integration connects to.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAAs5JREFUeAHtmj8sBEEUxt+JgkLQoaJC5U80dKejuIRGQicK0SmUFFoJnShER6KSaHSu1EjoUFEdHckl6M59NyY262Z2Zu/NZTM3v+Syzv7Jfjsz733v3ebGtisVaiHaqMUIgn0nCPadINh3gmDfaSdLdhfV+26fiS7vKNNYCy6M6/dnXXBYw74TBPtOEOw7QbDvWBsPG7o6iIb7iPKj1W0/0UCP+H/pg6j8LZxZ8UF8bxZOBEPoyrT44O84Unh+hGhrrir8hejoWmxdwy4YI3qw/CfKhKlBouNVYUv3rsTou4J1DQ90ixu3ERulMEF0vpH+fBNYBU8N1Z/CNkAsHlqj11GRySgN0bsL5ITMpiVEdqxtbpoiGNH38l58bCLxep7YcZqHj4pEpzf/oy6mLAJUkiDEBIwyZ7pyMsIQuHYiBNdLMTAa2Ld0mJyCCpPEihPBm2dmo/L0Jo7VAXPCCbtgmAebKVhb35o+GNITZ15mF4ypaktS4w/ujQtWwZiiaQoBjLLuvK5OYoNVcCMeuFkVE6/gL8o8vMVDL6XGlXeOwyoYwSXNjSMK6wJT6Z3YYI/SKPq5z0EwjCO7Kfjpx8Zzs1tL3DzSjGkQwujqBENsPBjieNjS6GyS7i0pxbGPMG7CtAkga18d6HlFgVC0heJLR5aUSf7cibWUQlAgqJBtnaQHEx0xnJMkCPt1U9xZtRR94rUp/ht40L3Ex2TdxZfGygwZgYJDZW+dlocAwtPUtVi3cZtqajF1DzOzHQ90L124r8xYyyiqaGuaj59e1ftYBRcf01VLUXC+6hqmr1PgPlQ4KQ/R7bCdjjhedklU1PpiCaLRUtIdYx20dELKn2KLCDm/L1zQ+qw+9cgGgOno7VyIpVPPrEAs1r6OXDNeEEd0rfnlfvEdaxEPrp6LMgXXQzRGwYLrYRqbXCsX3oj3nCDYd4Jg3wmCfScI9p0ffvXcxfuk21AAAAAASUVORK5CYII="

export function BaseLinkerIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `baselinker-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
