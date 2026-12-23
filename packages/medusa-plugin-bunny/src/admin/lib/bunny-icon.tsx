import { useId, type SVGProps } from "react"

/**
 * The bunny.net mark: the rabbit of their own logo
 * (https://bunny.net/v2/images/bunnynet-logo.svg), without the wordmark, its
 * shape and colours unchanged, on a white tile with an edge so the orange
 * reads in the light and the dark theme.
 *
 * bunny.net and its logo are trademarks of BunnyWay d.o.o., used here only to
 * identify the service this integration works with.
 */
const PARTS: { g: [number, number, number, number]; from: string; to: string; d: string }[] = [
  { g: [16.85, 6.11, 36.49, 6.11], from: "#fbaa19", to: "#ef3e23", d: "M21,6.85l9.87,5.36L21.75,0A6.8,6.8,0,0,0,21,6.85Z" },
  { g: [15.77, 31.08, 17.31, 26.87], from: "#f78d1e", to: "#f37121", d: "M16.54,26.73A2.25,2.25,0,1,1,14.29,29,2.25,2.25,0,0,1,16.54,26.73Z" },
  { g: [3.56, 32.53, 27.49, 6.88], from: "#febe2d", to: "#f04e23", d: "M9.67,1.79l27.64,15a1.34,1.34,0,0,1,0,2.41,21.49,21.49,0,0,1-6.77,2.64l-5.75,11.8s-1.82,4.14-6.83,2.55c2.1-2.1,4.64-4,4.64-7.23a6.07,6.07,0,0,0-12.14,0c0,4.22,4.16,6,6.47,8.93a3.8,3.8,0,0,1-.33,4.79c-2.87-2.84-8.42-7.63-10.7-10.77a9.1,9.1,0,0,1-1.95-5.55,10.45,10.45,0,0,1,7.38-9.46,12.05,12.05,0,0,1,3.88-.47A12.58,12.58,0,0,1,20.41,18c2.45,1.44,3.64,1.06,5.33-.36,1-.82,2.09-3.49.4-4.11a12.14,12.14,0,0,0-1.69-.42c-3.14-.61-8.63-1.19-10.65-2.34C10.59,9,8.43,5.35,9.67,1.79Z" },
  { g: [20.47, 17.54, 7.23, 37.92], from: "#ea4425", to: "#fdbb27", d: "M22.55,29.35h0Zm0-.36C23.83,22.26,17,15.84,11.76,16.8l.35-.08q-.42.09-.81.21a10.45,10.45,0,0,0-7.38,9.46,9.1,9.1,0,0,0,2,5.55c2.28,3.14,7.83,7.93,10.7,10.77a3.8,3.8,0,0,0,.33-4.79C14.59,35,10.43,33.21,10.43,29a6.07,6.07,0,0,1,12.14,0Z" },
  { g: [0.24, 10.57, 42.04, 10.57], from: "#f47920", to: "#e93825", d: "M9.67,1.79l21,11.44h0l.6.33c.5.39,1,1.17.35,2.61-1,2.15-5,4.23-9.61,2.6,1.44.42,2.42-.06,3.68-1.12,1-.82,2.09-3.49.4-4.11a12.14,12.14,0,0,0-1.69-.42c-3.14-.61-8.63-1.19-10.65-2.34C10.59,9,8.43,5.35,9.67,1.79Z" },
  { g: [-21.84, 7.78, 63.21, 7.78], from: "#fdca0b", to: "#f5841f", d: "M9.67,1.79c2.17,8,15.38,8.66,22,12Z" },
  { g: [8.54, 18.07, 17.39, 48.94], from: "#e73c25", to: "#faa21b", d: "M16.9,37.92C14.59,35,10.43,33.21,10.43,29a6.07,6.07,0,0,1,5.32-6A8.78,8.78,0,0,0,7,31.75a8.54,8.54,0,0,0,.18,1.76c1.91,2.16,4.67,4.71,7,6.87.91.85,1.75,1.65,2.44,2.33a4.18,4.18,0,0,0,1-2.37h0A3.66,3.66,0,0,0,16.9,37.92Z" },
  { g: [-51.37, 23.08, 74.88, 23.08], from: "#fdba12", to: "#f7921e", d: "M22.52,29.71a5.81,5.81,0,0,0,.05-.72C23.83,22.26,17,15.84,11.76,16.8a12.49,12.49,0,0,1,3.42-.34c6.87.28,8.79,7.62,7.34,13.25Z" },
  { g: [0.08, 16.72, 4.81, 17.56], from: "#febe2d", to: "#f04e23", d: "M2.26,14.84h0a2.27,2.27,0,0,1,2.26,2.27v2.26H2.26A2.26,2.26,0,0,1,0,17.11H0A2.27,2.27,0,0,1,2.26,14.84Z" },
]

export function BunnyIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* Its own gradient ids in every copy: the icon stands on a page more than once. */
  const id = `bunny${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  return (
    <svg width={width} height={height} viewBox="0 0 192 192" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...props}>
      <defs>
        {PARTS.map((c, i) => (
          <linearGradient key={i} id={`${id}-${i}`} x1={c.g[0]} y1={c.g[1]} x2={c.g[2]} y2={c.g[3]} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={c.from} />
            <stop offset="1" stopColor={c.to} />
          </linearGradient>
        ))}
      </defs>
      <rect x="3" y="3" width="186" height="186" rx="38" fill="#FFFFFF" stroke="#D9DEE7" strokeWidth="6" />
      <g transform="translate(29.5 18.5) scale(3.6)">
        {PARTS.map((c, i) => (
          <path key={i} fillRule="evenodd" fill={`url(#${id}-${i})`} d={c.d} />
        ))}
      </g>
    </svg>
  )
}
