import { useId, type SVGProps } from "react"

/**
 * The EU Compliance mark of Koda Plus: white scales on teal.
 *
 * Since 14 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
export const COMPLIANCE_COLOR = "#00A1A1"

const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAABA5JREFUeAHtWrFOG0EQXaJAhYShgQaUAAVQYFLQ0GC+IIiKDucL7HyByRckfEHijgpsiYoKCioocAUNCoIGGpwCGppk3yprjYc9765v74rzPemkM4bbfbNv5s3uMSTq9b9igPBODBhywllHTjjryAlnHTnhpLEyMSF+b22pa2V8XKSN1An/XFsTH0ZH1fV9dVWkjdQJF0ZGOvcgnTbyHM46UiEMGdeKRdHe3u6SMe5RvMpzc6nJeyip7SFIbs7MiJ3ZWVWZae5GoXF3J5r396Ihrz+vryIJBCGM1QEhECsWCqI0NaXu4+Dy6UmcPDyIVrstbl9e1OcQQXjv+os7Una7UpYUIOmycv0AATMFDaQpcdx/a7WUKlzgvMLItX7zDJOq39yoSWkfBm6fn8XG8bEK5PrkZKznj+/vO/2u8wr7riQkePr4qEhCmlEA6fLZmbpHKmxOTyvyPinhI3Vnwl/kpFBpNXG6GnoFMflLmXP95hsCo4OjawLaT4yFlKJBx1h67K/n585jOBNu/K+eAFbhcGOj8x0msivzKGRlxbN0AEC4srjY9T0W4EQqyBd9+fBnSZijyiYUEiUpcY4aK6Cu8CaMaJfn59/8fN0wqVAwkXP1dg5vwqUIYig4pQRIg5ipeoMsOjRfeBOu9JAuOqvQqCwsRH5nSi0bvAgj0tQuUClpoeKVNASgHAo4AP3OV1VehGvLy12f0eHQCSgrCXiKwTcVv6T1NVlHxQNigxdh/nDYAkhT9Fs9TeCSbcrNxY+rq66fVTzdwZkwvJdGG5GGpEGayhpBCSFrjEVrAsbSuyjauWEsH1k7E+bRxlZOY49FPYQncxK0yYijKifC3HsRbeRTZzKsVw7hyZwEJYn2larKx5OdCPeKtv5MScf1ZO69KIy6dwZ0767h48lOhHlh4BIGePWM48nce03j0ZQCXD3ZStjkvdSKNCDxUJ5scgOOflVlJWzyXhNANoQnm7yXypnilAXCxZOthPlD9FsDDqiAT6y6tCR8waVZGB42HgYgoGNMQS6ebN0Pc1mieuKim/yoIIzJycYFagEuqqCo8VxSyEoYEja9A7IdwaiTiIsL4QuMZ9ohqQbDIlmXkw+rpNHKfTw46HkuxYG8w9+YipsN8Fgc7FHbsQFz+3R09KbtNMHrXBpRRxdVlMWImj1yFxesiVdrDnr6ib9BYHqNh8qLik/H0/JG0eLV2gbnMy09warHgVlcqI6OdXVxkb9MyzoGjrBXDvcCCgzvykygXol7vHrpBRSovevryG7LF8EIH5ZK3m8M1S7HcOTLgefCqkIgmKSTfKEd8tnBCEdtKuJCSdqhoXBF0P8ASOJ9MX8fHBfBchgIPbkkkPtw1pETzjpywllHTjjrGDjC/wC1a+cLitk7XgAAAABJRU5ErkJggg=="

export function ComplianceIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `compliance-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
