import { useId, type SVGProps } from "react"

/**
 * The Empik tile of the Koda Plus plugins: a rounded square (rx 40 on the
 * 192 grid, like the other icons) in a magenta gradient with a white
 * shopping bag. It is our own drawing, not the Empik logo (TRADEMARKS.md):
 * the service's name stays in the text, the mark only tells the pages apart.
 */
export const EMPIK_COLOR = "#C2185B"

export function EmpikIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One id per copy: a shared one points at the copy in the sidebar, and on a phone that one is hidden, so the tile lost its colour. */
  const tile = `kp-empik-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  return (
    <svg width={width} height={height} viewBox="0 0 192 192" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id={tile} x1="0" y1="0" x2="192" y2="192" gradientUnits="userSpaceOnUse">
          <stop stopColor="#EC407A" />
          <stop offset="1" stopColor="#AD1457" />
        </linearGradient>
      </defs>
      <rect width="192" height="192" rx="40" fill={`url(#${tile})`} />
      <path fill="#FFFFFF" d="M56 74Q56 68 62 68H130Q136 68 136 74L142 140Q143 148 135 148H57Q49 148 50 140Z" />
      <path stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" fill="none" d="M76 80V62Q76 44 96 44Q116 44 116 62V80" />
      <circle cx="96" cy="108" r="12" fill={EMPIK_COLOR} />
    </svg>
  )
}
