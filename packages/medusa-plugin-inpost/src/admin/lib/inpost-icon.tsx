import { useId, type SVGProps } from "react"

/**
 * The InPost mark in white on InPost yellow #FFCB04.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * InPost and the InPost logo are trademarks of InPost S.A., used here only to
 * identify the carrier this integration connects to.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAA2ZJREFUeAHtm79rU1EUx09ssBisRiwUXBrBogg2S2ezOLvoapd21cW5HfQ/qHOWuuqgc5d21cWCIkRoRCgoFYMFpQGp7/Mul9zcJsT43jv38ZovlPa9NO373vPjfs/3tqXjN+VjOUU4I6cME8JFx4Rw0aFDeO6RyNma5AE6hH+9E7mxlQvSOoQPt0WO2rkgrVfD3zcjsvOG9FRVQkGP8MGmiTSkr6xJKOh26b0VkT8d08RmGhICuoS7n0W+PDZfB4qy/j5Mau8/NREOEOWyhMD+E5PaM7dNXSuiFHQ8pFtD3L9XvStSqZsMmLpoSqHz2iwOe3oCJIswDzf7IHqI3f+LlEuW7k0zm13uLcTXZ9HHxslFSYBkhHmQwx2Ray/MQ/6IovBtY7wo8L65h1ETW+/dg6hN+5SRTkpbQWFVlG1M3fbo9y28FDlXN9cQbK9GC/dKskK6NUyUSHFLnChBfBD8RaJOW/dEfier0VFIv2lB5ELD7LOQoQbt3ut+j6+r3y9lThZk26Vtpz2iyzppen2rfw9mQVgYBehvS3ThWrN3TYP7sCRa0FdavqRsr4gmdAkTXbduUxAS40KX8OXl/mtmZGXoEUZg+MPCzx3Rhh7hSr3/GpExSphkAD3C7L0u2KoCYHwtbacZxAWSkGlmumZew6hDMdGIEBGkrI3itEfYv1bC+BGGYLlqPgNLFnCfSMave6PfoDEwgAGgJzzo0Feb/ffIho93VGtZr4a7A2rWamrFSOsRHiYwII22rjVFA3qEY7Ng++Q9hopP99Ukpq6JBzk3fYk6ZBWhKy0Pnvd36wBWrS5hyPoOiLIhny1h5KR/rMKg79Yyr2HiKSF9wggKonarJXLzrVFjfrPijMnde/HCfK2dEVI28dZMRK3KIn2HWTeDTDwFEZKeTevarUR0b/XfbFqXNIvE+zp5tmkhyUMD/Gh7JDIOSGm3eZEVmPEZRDs5YTSynZCSnBTEB+XrxgYC/Ex8bXfiSgH5PEy7FI2f5xtmhKSZsZhkDh+MoAkQjnBs6M0PP5nICGHOh6lX0nd3QbSh70vbk0IaW6E9LWAbE/DPm5SgS9j+jRbbl7IBb6FH2J46xNuNbqNyodelF1v8OnUPy4dOhONpKTxZoEO4spgLsqA0+a+WgmNCuOiYEC46/gKPbUmdWGS4/wAAAABJRU5ErkJggg=="

export function InpostIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `inpost-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
