import { useId, type SVGProps } from "react"

/**
 * The Stripe "S" in white on Stripe blurple #635BFF.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * Stripe and the Stripe logo are trademarks of Stripe, Inc., used here only
 * to identify the service this integration reads from.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAAyZJREFUeAHtm79PU1EUx79VGXiMLSPopMXBiDhh9E8g0QWSMmni7KCJSRODA5P+AzLIogmTJkwOThqZVDaJxBhtR+toOzDg+3q58aX8aN8557a8x/skN6WkKe/7zr3fc869j9Kd2u4uThCncMIoBOedQnDeKQTnnTMITKUCnL8IVKvAxDlgNHK/S9JqAZ020P4DNH8CjYZ75bAmiOBoDJi9DkzPABemen8+eQOSn+eN2P4CbH6Ox0eYULKutKavAvOL+6OoheIf3oMaswgzqguLLrIhsLqBJoIp9kE9XqOTOPaYuPRCLRtiiVrw7A03soJa8NwtZAqVYEbW2o1DoxJ8LZAjh0Tl0v0UFd34YoKvJIorr3LFOf3EWfc+JGLBErHrr9w4Cormd/dbpaVFLDhtJNrt3mKJr6Hfvon9YTyuw6ecMQ698BgdQ3Bav9zYeGeX+gbWHnJGaFIYRVsgjrCkdfNTc/21i9wwEAv+LbxgX5kxYh/eA1+3MFDEgmlCvFipk3rhPk0NSrwqD9NJtamDU7ySEE8n394KN+VVgjc/6aLcDcXfvut+5pQPsdbVLr264qa3NYz4/bp9J6YWzAg8Wf5fKlriI27ZkZnkYaaop4FEEwq2En36yqWlJRjAaU0To+gQTQB9gn/j+zeoMK+0aDbcXXy+Yh9xRjlSlrRmEe7GNwB08RJc1LWMjAA7O7p8HfzkgRfHsfYSuDzjNg00aUybAoML9vAYhdOdg23f3E1ZyqFgTmt+n4ShHKYxlXGNP67L1nlZ0RurBGsNhOt89RlSo9kDVwl+tOwKA05RKZnpljzadk9yszodiDEzrYPavWbjaHPhkpivITVSwyLmLp1s9whF06S4XlkpcUR7h+L8jKQiO9Z5mAbDwW1XC7RrPnPPeHCpaMiUYPqDdvcyU4L72cjvRWYEsxGx2JvOhOCNeN2uvYAJA2sepPRzAJcGlWBeiLbdOwymH36/delp8pwWy0P2utojThYlLFBCCPWYP5j272B7cu+ct+rel8ddRZWsqnxb2PwRH9u03B53r1LUglLxPw85pxCcdwrBeacQnHf+AirbDEA5SORWAAAAAElFTkSuQmCC"

export function StripeIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `stripe-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
