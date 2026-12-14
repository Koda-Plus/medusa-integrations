import { useId, type SVGProps } from "react"

/**
 * The Loyalty mark of Koda Plus: a white star on amber.
 *
 * Since 14 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
export const LOYALTY_COLOR = "#BE7900"

const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAABG9JREFUeAHtmk9IVEEcx8dYSEFpDYM1FHaFDgqRGh3UQ4rHDiV4DNJDx7AOBZ2yrh2yOiakUDcjO3S0jLAOYmtIGgStouSCkhsr7R4War6jY7Oz79++mTcb637g4fPte/Pm+34zv/n9fu9VvblN/pBDxBFyyKgILncqgsudQyc4RAwTqg6TyNkhtr/9ZZpkU6vEJFUm1+HaxnbScfUtEw1y2RSJP+kju5uLxBRGh/Tpyy8PxALsn7rwgJjEmOBI5xCpro8WHA+39JJwrJeYwpjgWP8dX7/pxohg2brZnVW2cUxa2Yhg2YKJmbtsczonKAIX3NB2qcC6yU8TbCuFlQMX3Nw9kve/aNlSWDlQwbAYLMfh1uVgH2vxwfktwVs5UMFWc1dmfe6h4zW6CUywm3U5G3NjRq2sXTCiJ3S4dfBp3nEr6wKIla2Ma7GUiVGZLnzF0ugIPC9i41BNmP49Q+oi7aT6eNSyk7Dux/sxx/bOXYtbRmJ4ILs/FkkmhbV7je1nU3vruDgyvOJJMCx2ou3igUirjjkx/7jDNUHAPZBYFAMPYND21vIrkkrMul7jKripZ4QG+GPED+jMytSwp44APEwkGMU+UM631zeYT3DCVXDXzYTnDkBgmj5tDL3U91km1M+wQ7ACi9fRqYLhXnuy3dN1uNf7e/WO57gWAGSxaDT7kwpLLtKh9HlvSNF5heN+xFmxvTzNNhE+ldgWjrKHIa4CwIuTcxUMS4kNo9H1D2N0iZkkJsE8Ff1ApPNKgWD01Q3XZWnlxXBezAtaByfYDUsF7o0+iHB/4YarYDQUH+/7b0TbiUWpyEt9zFPg4SS6qec6MYWqWOA50rITjZqUiSwnSu+hKhYUFVraiY72jwYqGmJj9B4FfSlSLCg6lnYSHcTwRuCjSyzwlTzYiYaVsUbqAmuuHOWpiAW+syUuGkEHB2t04/5bBR00deePGNxLRSxQSg8heun5QN6xBppk6ALRlMjSswHlVzPK+TDLWIRO6MxhkW7a3ccvWgoA4ryV57UKud//YnPMZx0PU1kwgnoRJBS6SCfz2/KbNoooC5Y7kdH4+lMuGsgP1w/KguWCm+i1VZGnR50GwcovxGVP6lTKwRxEcs+vSdPhj5TOzhnJ6d5RDUNaWbDoSOyKADinmUZMiMSsHM/qzCjZXJgsEM7b49fID9cPSkNaLr/Iwxm/I/rqupVgoaedl8VvKOBZxeNimzo8tZJgOw/tVagIxOBc1NBQk+akN/V6aqUhLRfX4KHRWRZT23Rsi9aqNvYL7/i4pVEqIuA6FOLRBor38jDHQ1b5JkRJsJwoOH2vAQcEAWLJFvuYv7CsnXDZJ8BTJ4l/lAR7cSJWQkWw9HydGiLJhQlmVbdK5NFSDulMao3YzU43oQXn0/Pi47OuUyKX3SEqKH2nJX93BYp922CHlXAM7/lHHUpJhPKHaegQ8tZQzTFq1XeWr0RVgPBwy3mSy/xibat+xFZV+SK+zKkILncqgsudiuBypyK43PkL0a9aLZOkbucAAAAASUVORK5CYII="

export function LoyaltyIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `loyalty-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
