import { useId, type SVGProps } from "react"

/**
 * The VAT Whitelist tile: a white magnifier with a check, on violet.
 *
 * Since 14 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAABItJREFUeAHtmj9MFEEUxt+sJkgFoYHkCilIsAGtDiquhEpDowkJNiRURCssLWwsbOnsIKE1SnOxu+u4SqHCUEBxCTQEqoNE7tzv1pG5t7N7szOzJnfcl1wM7u3s/eb9mTdvR3x4+7tF90gB3TMNgPtdA+B+1wC433XvgB9SjhoaFjQ5RTQ6RjQyJujRcPT/1w2iq4sWndWp/blp/L/axzswIOdLRI+nRPuTrLtrp8ct+llr0clxNBF5yhswQBeXBT0tisz3ysm5vCA6qDXpRy0/cC/AcyVBC0vBP5e1FVwf48wWiarlZtvqvuUEDKu+WBE0PaO36knoquf1yGWvLqLYhUZCMEwOrIp7AaoKfz9fCcJ/m1Qp+4UWtrslJKGXawFNFOLX9itRTJ7XzYYGOEJBFw4Y59tuk3zJysKw7OuNIGYZWHQv/HGIxSyCB+BTLROtbjzoGDeahMAbtNU6jOTEYauh6+1sZYdVhXs/f7pte4gqQJeWsidDnTIDI0Fx1wNspezHAojz71/isYtklr7MmSkTMOIWD1blE7Zz3HiWRiIbclwJMgHDrdSlBzGbB6wULK2GCMJovuRmZWNgWJe78t5ufrAQ3Jsnq2LJrfw3vvvJTOffcDeXBKUKWR8fnZC94UlScv22lTHwbCxR+bHueEHQm/cBvfsYJGbiajmetW1lBAx3nijcPQQ7HB/WBSzWc5kXeEKUQgEjqzQoqbIzkREwr6ZOj92ty2GhpEkE7Clza14HmMoIeDwGTE5Kgt3Zuk2854yVqeMFOysblZZ8F3SZsnVbCONwLsykcMOvu63YNi8NNi1M+DXbnZmRhfngNw399wBT+rtNRCYFGOJfvW4Dq3vmSJ4ubSpuTcSZhHaBha4b5EVGLs0fllTe4XuogdXlRUID1BYW4ha9slwljCzMB59ISRhYn3nhPzrmBivHUHWZJzAffLyQ/n0dtDpWVliIV1e2PS8jYHUNhKZnut+mg7aFhXdMKsC4P1cLIzbVehbuZVLPSmj8ONxvAwvxyoobIIuMWzy/Dlsds4zEtL3V/cGARuvGRbzkdOlmGi9LeIiarbs32v0IGwU1YcFDXCxsDAzY/UpnDe2jA5EmfYfFrY7PVHjUKq1YB2JxOZ/3cdgfow3MrevanM/0a2WDTZXPjqIUYF+tidguLW1zYarM5jkKkxdvo8LtYA0f7g03RmXG80O17KfDYuWPsDJ3LSwd65sPnLoRaAGvb+rfZhRLwnpLqEq4HExD0tIBytefJvEG931WjCasW9ZHSG2HzX7TVzg6CdeTeHDnpBiWnQps3uGOqMlRNcH1UY/DkrCabm+LezFhmFD1uiu08HH0EJaJ3vaRF6nvqDAxq2xb6QItfJ61hDVgcVtwgB5oQsEntMjjcCniUX66tWLQLjo6jLJ/WgXlC1rkfZoWPxQxiw28tDxcFS2b83p6f0w3liu06LXjw67QPXdOCxkf76HVjQzg5wxfsvXkwTQdtOkOKteDaXkK0DgtgLeJcs02Uc8CQ0h+fDPTTYPDpf2uAXC/awDc7xoA97v+AB7jRjr1nfB0AAAAAElFTkSuQmCC"

/** The violet of the tile, for accents that have to match the icon. */
export const WHITELIST_COLOR = "#826FFC"

export function WhitelistIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `whitelist-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
