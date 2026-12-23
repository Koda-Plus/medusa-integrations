/**
 * Sized photos through Bunny Optimizer's Dynamic Image API. It has to be on
 * in the pull zone (Optimizer, Settings); without it Bunny ignores the query
 * and serves the original.
 *
 *   import { bunnyImage, bunnySrcSet } from "@koda-plus/medusa-plugin-bunny/images"
 *   <img src={bunnyImage(url, { width: 640 })} srcSet={bunnySrcSet(url, [320, 640, 1280])} />
 *
 * No imports, so the file can also be copied into a storefront.
 */
export interface BunnyImageOptions {
  width?: number
  height?: number
  /** 1 to 100 */
  quality?: number
  /** e.g. "1:1" or "16:9" */
  aspectRatio?: string
}

export function bunnyImage(url: string, options: BunnyImageOptions = {}): string {
  const [address, hash] = url.split("#")
  const [path, query] = address.split("?")
  const q = new URLSearchParams(query)
  const size = (name: string, value: number | undefined, max: number) => {
    if (value && Number.isFinite(value)) q.set(name, String(Math.min(max, Math.max(1, Math.round(value)))))
  }
  size("width", options.width, 5000)
  size("height", options.height, 5000)
  size("quality", options.quality, 100)
  if (options.aspectRatio && /^\d+:\d+$/.test(options.aspectRatio)) q.set("aspect_ratio", options.aspectRatio)
  const text = q.toString()
  return `${path}${text ? `?${text}` : ""}${hash ? `#${hash}` : ""}`
}

export function bunnySrcSet(url: string, widths: number[], options: Omit<BunnyImageOptions, "width"> = {}): string {
  return widths.map((width) => `${bunnyImage(url, { ...options, width })} ${width}w`).join(", ")
}
