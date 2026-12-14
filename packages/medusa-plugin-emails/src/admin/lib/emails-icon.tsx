import { useId, type SVGProps } from "react"

/**
 * The E-mails mark of Koda Plus: a white envelope on pink.
 *
 * Since 14 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
export const EMAILS_COLOR = "#D949A5"

const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAAzpJREFUeAHtmj9ME1Ecx3/UlqhtsE1jq0kNoQ4wCAsLLC7WQZayd3LRxUUnFicdmGDQycWJHVxccNClLC52oQMQhZC2YtqYVpBC9b6HD3vXo/eud9e7vL5P0jTX3r37ffv79967DhUfrPyhASJAA4YULDpSsOhIwaIjBYuOFCw6Ayc4SBYZyaTp6lSCgokIeUmrcUz1/B79XN+2dN0Q72oplAxTajGjvvuJZrlBuwvrdKK888AV0n4VC2DTLcW2QDjEdT6X4Hhu0pdiGbAtNj/BdS5XDl+ZTGqOS0t5JXd2yEui2XFKPJ4+P47Nj9OPlYLpdaYeDoSHNd799aXiuVhQWyvS0Xbt/Bh28oS1qeBLEe0gqNA3ns1Q0MMQh7Drj6bpcjqq/TwybHqt5bYE0JoQ5gghq23BLuGZlBrKvdaUngQD3BCehscPFOG8bcHO/ZJPZ9X72aFnwQzm7draJlVXi+QGKEjx3BR36+mG5anlYaGsNPu65jP8+sipsbdZR3Ob9X+MrRcLG1BArWJZMGY2Ow/fGbYAGJhWRKNv2wVjjL6e6whhTClxb9hwUqlbHrfnkGYF6+bzu0q1jJHeWIT6/suP9HurZmlcCESuGhUleLS0nLdVL2zlMLz97cl7VVw8d0cx8v+CAgaPvppTfxSeooaQRZ4iX/UwrzpRI2wXLQBRyG3m2XZ4Wlg3r2JFVHnz2bEu4IhgAG+XljbUsDPytlELY8UuMpsyGK9O5eWNngpTNxwTzGDejmYnOsKTeRvfn9aP6dr924atprq6qUZEq9Ekp3FcMIC3vythiN6cWrzX4e1QMn3Bde54tR1Xt3i6tTA9OOerUgDdFAtc8bAeVrCM8tWJVmOFvggG8Pb+i0//QvqsGh9tVV3J0270TTADwpt98qYRcl9adKRg0ZGCRcdU8Gld2ye9fqbUjt6WljI/N8NUMNaieDGw4jFas/abkcyYZjcE83CeSQzXxAML7/ZtG0wR8fIThwW+OThXDkOwfuPOT8C2A44FCuASjJDeW/jgS9GwaVexjXfxMWT137RYxGPFg2c5XoIdy7PnXC49EBcF2YdFRwoWHSlYdKRg0ZGCRUcKFp2/PwZbw1HWOq8AAAAASUVORK5CYII="

export function EmailsIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `emails-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
