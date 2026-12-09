import { useId, type SVGProps } from "react"

/**
 * The OLX wordmark in dark teal on OLX aqua #23E5DB.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * OLX and the OLX logo are trademarks of their owner, used here only to
 * identify the marketplace this integration connects to.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAA1VJREFUeAHtmj1Mk0EYxx+QovRDq5RCaqIIm4luDk4y4NJFTXTSBCY06CRGJzW6kaiTIYHJJjBBopMm4oCLGnXSyGIkkKjRSimmFtJC0Pu/yduUpvdV3trmuF/SMNz7Xu9/z+cdbej+9vkvbSMaaZthBZuOFWw6VrDpWMGmYwWbjhVsOlaw6TRRjdjIZunH3Xtlx0K9Jyh0soeqQe0E/1mh1Q+zZcdajhymamFdWsZGdoUyz2do9eMs5efmae3nr8LYzu5Oau46SLt7e2jX0epZaStoCf795CktjU858VeO3Jd555OZfklN7W0UvTpILXUmXMmlYdXvN+7Q4miCK7aUdWZ5vJOemKR6QmphiP16+fom19XB8QiWoFov9lE9IBWcvD9SsViXZRYKcPE9p+OkS2os4YSJS2MgQNGhQfbXz30GxIZvl51PKDgzPUPZ1+/ICxAOgePHHOE6QEhp+UKoQBBEJx+MODlDFWEMpyemyEuwOC/AJkC0rljAtTCsq+rKcDOVZAZLIScUu2OluBVBF67g7Jv3JGPv+XMUPhN3BCArL41PUuaFeMezr95qtY2NwQDpAgNwx3gD6xLrIuvuu3C2YC2n7g7J625+boF0iAz0kU8j7iE2NnyLP84bkLlLmJNxZZlYN+NjI5GgVES7YtHxcZ+hChC5jCwLqzYupXM2d3VKn/N1tLFPVPgMV7BIFBaNProceYlniOblgWysUh7d7I3EyP1+3gB2SwTqaimIe1kp82nW4RT7Hp3S44rmwc3SOJOK4hglZqH/CoVPxZ3NyTGLLz9+JnVZP2s+dMhxPEn4jmDdXMFYGFpCEbDo4liCVEEsenV6QmjsCPq1kyDXpbEwr492IXZO9gI3G6tm703vigZbB7w74cC6qNtbpbj06JSswjpEg5gUDUZqVN1teYvczzm9yIhJ3oPoA48ekvJaZA+gwUALWSkQG2GbpntKqhZKVzxOC8kSRFpwvVN2ciay4+Y1Yefzv1G+04KlgyxzqxwQYFW0mO7Bop7QusRzDwiRS/2sDn9yuqq1ZNGt5SF2a8msWW8Xd8VUdBEPq+H2IqDZRNQDNfvPA+B5QlN7lKpFg/2tpeFYwaZjBZuOFWw6VrDpWMGmYwWbjhVsOv8Aag82QCfCuN0AAAAASUVORK5CYII="

export function OlxIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `olx-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
