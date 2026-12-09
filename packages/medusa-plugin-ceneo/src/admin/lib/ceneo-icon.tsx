import { useId, type SVGProps } from "react"

/**
 * The Ceneo "C" in white on Ceneo orange #FF6400, in place of the orange
 * letter on a white tile.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * Ceneo and the Ceneo logo are trademarks of their owner, used here only to
 * identify the price comparison service this integration connects to.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAAudJREFUeAHtmzFMFUEQhv9TSYQGjRQ2KDbYmPiwxEKMFjYSqCyFxFjYSKGJjfLUQgsTtdDWZ6eViDURGywfltqIoZVEGzSxwPtdLhh4cHM3s5fNsV9yebnkLnn/7szs7MxesnYFa9hF7MEuIwquO1Fw3YmC684+VMXgCHD8DNDfcFfPAXeR1R/A8qK7Pn8AFmfgi8Rr4kFB564D56c2xEngAFD0u7vA9yVY4k8whY42iwntxELLVLgfwZMvgOEJmMEZn01Fzz2BFnvBd9rOR33w6Gzq4/PQYBulLz32J5asLEGLneAsOPnCyI9tlqVDAy5ASaA/zj0F2jNuxnjPwEbLoN8PX976DgPXbBMW2PiwNEgtvAReTzmR28HBu/Ee6Btw9xyUe0M7v1MAvWD+wYdf85/jH791DGJoMYNpotKaNF2L9SYtXX4YYYtgZMKb0QetTj63mfZb84ypLDrBDDSZr+2Ex9y4KDrB3BBI+DKPUNAJ5u4nD0bXQMyZ6ARLzJlbvoDQ+3Aeqz8REuUFc/2VYJD/WuJfsFGGZEUs4omRBKwAiTNcd6Jgc7RVS2PKC5amiz29CInygn8J19fugwiJ8oKlCUXfUYREecFZAS4PaUZWEbqgJcmTGbQCSlJ0gpc/yZ6TFgoqQCdY2vaQFAoqQidYWqtqjAWzHusEM2hJZvlfn9hjG6YA+kyLJVgJo9OpaY+gEPR944CnF/yxJV+Tr72RFe7pAg/SbsbNtOVyu23qDnubp9CEhj+/ga5u2ex17QeGxtafTdIsbF0I1+oTF1xR/+or4PTEhki+03s4jRdCS8rBriHusxFODJrhxG639Gzcb/3q4jQssBPMrOv5OLxBNyga9Dpgux+mybGX66PTQOsJ6shDBjsN9Dc2v63gQN63GUi/B9NogtsdY5BAoTzbYRCsMpJKPgHgsnOk4RKJ/pPu/v+EguaaHT9c+eZ+mbZ6CIJJ/Oah5kTBdScKrjtRcN35C8/l2FY7oediAAAAAElFTkSuQmCC"

/** The orange of the tile, for accents that have to match the icon. */
export const CENEO_COLOR = "#FF6400"

export function CeneoIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `ceneo-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
