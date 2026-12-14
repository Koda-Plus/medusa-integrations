import { useId, type SVGProps } from "react"

/**
 * The Coupons mark of Koda Plus: a white ticket with a percent sign on rose.
 *
 * Since 14 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
export const COUPONS_COLOR = "#EA4361"

const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAABBxJREFUeAHtmj9MFEEUxt/enXB/RYUEGmkwkY5IKXQGKDXaSEMiVBg75VqxFLTSEBspMFErE+nAlqNU6LSg0UaMJiC7x93B3Tnfhj33NjvMH423LvtLtlgyuzPf7Lw335vD+HblVp1OEDE6YUSCw04kOOxEgsNOJDjsRILDToI0MLJpMjJpaiV1q0h1s0iqKAlOjg5R6sYIJfp6KQhUv36n4tJbKq0WpJ8xZKul0/kpameCg8j+m3dkLrySaisVw5mJq4EVC1LXRyjNLhmESxrxmvS8rLL50V5OraR9oJ9iPV2N+zT7KPtsaYviWij41MBFimV/J6jS6hrtzS1SqzHZdeZxno2v377Hh2ljYy0XPhz7nHBJx7KZpvvKxicKCqXV9eY/SOwcYsHdnU33te3WLmU3NdNqunevRB7/tfHwxqsRdsE6KDstpH9z+4cwS8dZBs3NTNqzDnMgSiaJC712e3y1vflF4fuRTJNjw6SKsuC2oUE6xy5ka3PhNXcbwOCdDJqbmWKC73DfCbEdj/KNGMxOj9Pu/Se+bTGBufwktV8eJB2ES5onKDk6TGefzXLjpmYVhe8AXrE22ZRvW6wa9MkTW5PwBkLB8Km4qj7ZGQPoeOD/5Sz29WFQDrc+0+7sU982fmIxaHPef5+HuYi7zIYDxoa+yuvHhw0wVH55QGewmLCabnbuPqSDTbX9mSd2596cb/yicMkxP+8GHtpi+UGlalLK0k51gk7ceCdAhKpYkBxr9vIYAwoG1RJRa1uC6JqrI5VyUUcsiLv6qB1NvA7a+3DFFS9IXLHuLuEz2mJZKLmfOdz6QrpoC457LGfdElQpmmLtdhonGzy0BGPG3UsMcaS69ciKdd7vFg3TIWMj/dASjILbPfjy+ntu2z8V6+ANIdVE2RiPbEPEaLyn0+7IcVAOxaVl/5f/JbGgtLJmb00OmHSDGZTSSsGOadlsLRRsmws2aL8NH2Av9Bu8qlj7mIZNJgb+k9lKb2LCPl9kfbmPcuD2cAG8c1diIoVLGkaDJxYOjHd4lp2+qfRlIRbt0Vdm4ppvG4v1xTuhdEyRCKFgP7H4ChC6N/ec+1yVVVQOMsu4yixoo71lcduhT5iOmmJIOChXS+bCS/toRRQzDReUSdH+i2XhUkNJmDparpbAVMB0IJTQXtnlkSLlwoZUgnBWgSyYEJX2eP8BKxiI1ARHP6aFHaFgr62LaTqcoCAW7Ek23jKtlbQNXWq6l8ktwqRlW7rb4417ZMZE3/mW/9SC7dLr+CoSJx5CwXbR73E46OjUAAUKnuPzIpW0sO8duoxB0MB5liV5IKB0ppU8Os+K9YiL/X8BYharT+X0w9D59+Eg/MsD0PmdS+t/PEQFf5CJjEfYiQSHnUhw2IkEh51IcNg5cYJ/AddMDcyLn401AAAAAElFTkSuQmCC"

export function CouponsIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `coupons-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
