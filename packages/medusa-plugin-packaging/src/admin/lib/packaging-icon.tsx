import { useId, type SVGProps } from "react"

/**
 * The Packaging mark of Koda Plus: a white box on green.
 *
 * Since 14 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
export const PACKAGING_COLOR = "#00A671"

const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAABTxJREFUeAHtW01IVFEUPtMfSVFq0A8GaUm5UMiisBaT0SLdxESbWqWtohYqtQmKJmgb2aKgFmmbflaNQVSLyGyRFqVlC4vKhAwT0rESh7Sf+924w/N673v3vXnvLcb5QBjf39xzv/Odc8+5byJ0vekvzSLMoVmGnMHZjpzB2Y5ZZ/A8ChH58xfSxoIiql5eyv/vGR2kxOAbChOhGdywIUrxit3M6Lxpxz+Nj9CZ3gfU2v+cwkAk6IVH9fJ1dH5TjDNrBxje9DJBic/BMh6YwcWLCqil6kDafU3R2v+MM/5pfJSCgO8GQ6cNZTsoXr5beb59+D1deNvBP59mLr4xX81887vHdKGvw3fDfTVYp1OAu+yLxIwgVVeyhRtevKhQeY/f+vbFYDudJicnOFPNjFV81gEe0VAW1U+WT/qeS/u2xckjoNPb0UOM1RpambdEec1Q6ge1sYF2fhuwfVb78Ae6NdBDBcxgeeLyF+TR/jWVVLy4gF6xVJacTJFXeGLYSacqgKW9T66y3PvF8Vq49+1ofSD6ds0wdJpgrNasKptxTrje2K+UkqXDpduNWILrX37/lAbY8/Ac3GtF1bJiiq2uYN8zQT1J5wm0whXDSDMIMqoByjoFO2BJFYyA+JsH/B47XaevtdE32G560UamMGb4NPvSRsaujNaPz6m2/QrdH+qj1J+p9HFoF+lHxxLyM3RpwpKdvsH2GJs0pxghYMQwBttdc2wGW4nPvUyXLU638/sb10d5+lEBUtj58KKjJhE7zm+OMS/bOu14kk1ayZ2zRt5ixDD0Cv3JKFuygurWbnFkKfV7irN0jeVTXRRu3LDDVt+xonKeEVQrt4Vz51MXY7jv+zA5wag81OlQnIO2u2uP8TRlBzBZ13WDKu+d459lgLn+PaemeQJy/KNdR7ixTuMwgZHBcrDA8lAGghQG21K139HwnuQgd8H6zhtKwxGk+vec5M96tOuoklX5PlVAU8FTAwDLPeRUHUsYpE6vVmDJWHn/HH+eDDAmaxVADQ29Y7K8wHPHA8s8HUsYrGBJlcasQMBBisKzYIz2OhaQkOMxQYgHXpFxiwcs7Xx4KV0BWSH0DQ3auTl0CvfV1czwgJK2szzPZwpfelpguJHNPli69nFmZQMNqvTN0wwrOnQ6RazAM+EBJinHBL62eEQUxkBVJR80CcPgDUt5KtJXR5BKJq6rQyA9Lbg5/lS1Lj6DVRXAItzXD9fVIdAmHowGSwhgB9faBy+wHu/1z3V1CLwvLdxcp2+hU8SAoI0FQmvEC8OtKez/GvqSMp8HhdxWS7YjZ3C2I2dwtsPIYDk/mhbbQULukZnmcCOD5TzptGoKA/IYTHO5kcFYHlpnEAWASUsnCIiWT6yoIn0MxrZ/NSs0zFyaFelnXk/vSrhp6fgBlJK6lg+ag6YubVw8NL/rYF3FQr7zYAVKPsw2zqtaNZlCbOvoSkkYG3fxva6iNBb4qpYOAohpS8cN0Jrtrj3Ony0bK1o+dS57W67LQ1HyYcZltkVLB9siezuuet7Mhk5RR+veHhA1s5fqylMedmrpeNW3nU4BP1o+GTUARMmXGOzlXQxVS8dE3046RTcT7utHyyejDXEBbHHoNs6wDQK2xJZM9YrS9HmwNPBzhO8qYPsT11qB8yde3aX6rpu+vevh+0stYFmlb7fIRKd2CPC1pUKjXpYM6LS+82ZgXZDAX0yLrS5X6luGnzq1QySsnwDoXk8KozVrRSTs3zyAcaQtGApW8ZJLGN1KgUjuRx5ZjpzB2Y6cwdmOWWfwP27F9MMFB/t9AAAAAElFTkSuQmCC"

export function PackagingIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `packaging-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
