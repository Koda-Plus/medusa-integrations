import { useId, type SVGProps } from "react"

/**
 * The Negotiations mark of Koda Plus: two white speech bubbles on violet.
 *
 * Since 14 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
export const NEGOTIATIONS_COLOR = "#B65ADC"

const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAAypJREFUeAHtmzFME1EYxz+wjV4bBNrSEtsEhjLUBAdLdDBRRx2Fzeiqs4yyqqtxk1lXOyqs4mKiDpAICR2u0RqhtdIauAiHev/T1vZa4N2790jver+kuVxojve7e/fd933v2vfyZv439RD91GP4wl7HF/Y6vrDX6TnhAHGixIIkEl3bp73tXyQbW8LBcD+NXxs0PkMUCImfHFpJp/VchYqvf5AsmIWVkQBdnEuaW1ng2OfuximaUWh5fpNkwHyZZMs2k7w8QOnpYZIBk0HEOONW2Y1326QLvOdw/MhZpbE/fn2ICotV4fc1k3AiG2rZX332jdSFLRLNpDGdU8bVBUEjRuBE48SKhGlKB8KtX9t4L3YQdSqrWuv/VcQHRj/x8Dq+sNfxhb2OXy11M4mpsJlro3CpFX4ayU/VdqHhqiucvjHcqNJOj5005S89SplVHCuuEta19rwa4ufvjRIrrhJGyfjZmMKVj60pKHJufFjoKuGoZdDWK4oGwYoh/fbhF1JfVVv+lpgKEQvCghbuo3g2TLxANvmvUqpTK+we+H11ccsoIQcb+4HQCWLBsTBEJ+/EzQgqEkxdrbRHonEkLKvto5V1yue+kwz4u5aSZHFl156XpXUwuUarxP4226yySASQEPCAdlFlTZPequUSzs6OtrVpl59uUnFJXntVFFyPJbfKAibhw7qTbpIFTMKq0S7Vd9qlD5LN3I7S1Sdj5rbbYBJGhvPm/qdGSofth8dfO8omjOQDSzEIbNiypnzHBXPQgjRSuiMPaKlcIN5N+B0P0RzXehQrwkdjXT2YmImYVU9N3SVerMd0gnBh3OsYYHOwytyKkRNwzOJSjdZfOM+vpUxpFOooAESB2yI9HbHdzumEFGEzoj8otnUmnIJ2zoW5M46kpUWU+mMMg4xkTnG/IqGMBBtLqKAuvTJfIh6kh1BUT7wVVB2cvImZ/28EmI27WfbGXTOueA7nc5W2gMWb0Lgm8egk3Yy+s08suCrTOkxaXagRC65aagGQBqkrA+a0RhVnPgYZG359bv4JAN4G1Mr2OpuuLh7sygK/WvI6vrDX8YW9Ts8J/wHV+R/aw3rW0gAAAABJRU5ErkJggg=="

export function NegotiationsIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `negotiations-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
