import { useId, type SVGProps } from "react"

/**
 * The Allegro "a" in white on Allegro orange #FF5A00.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * Allegro and the Allegro logo are trademarks of their owner, used here only
 * to identify the marketplace this integration connects to.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAAuZJREFUeAHtmr1vEzEYxp8gFspAB7o26VZYiERXSjoBEyVsfIjwFySwgtRWgjllrFhAzJRuwNTCipDoAowpK0i0A2EsebAitVF7Z79+nfgu95NOJzWnU3+y/X7YV9q/hX2MEScwZhTCeacQzjuFcN4ZO+GTCMnpSWC6CsxdB6YqwNmK+Rvvfbq7wM+Oue98Ab596F1bwJ9dhKCkXmlR6FLDSJ6rQQylP77sXS+giZ4wR/BqE5hvABOTUIOjv76iJu4vzBGtL/VkWwjK+jLwegW++Aet2Vp4WVJfBm4uwZdsRWlKzy3CB3/hbphoeix32mYZCfFPS786ds8x+HzdAv7uHU45/OdnLwOVqt17GByvtMyaFhAuD3PkP20A33t59fNGel6lCKfs/D2kwpQ3MmGO3EEo+vYZ8H7VrXjge9Ya5p4WnMpVc7FQcURnhDmtmXslooNw5Piua83k51jUCIR1Co9+ENEqByn8/HfyMyxE1u7DFZ20RFHN2pfLopMyerZBboB48/CP7eTfT8lSU9hu6SgOdkpJTJxJ/p1RXUAY4cG2kBGV61KzqRCiK8zIyZTSF4wQHeG+qE//OyT8hDl177ZNw58R5MJcm482xcFjVMjSEkc2g7JEJswWLYOyxH1KU5T7VrawauJmHFtDl9qXscGz2T8Kd+G65TYLRbkH9W4VIrp7CIGbMHOrzehS9smCqJsJjdsaLlsW7K8eRClL9IXZGytvnmviJmxTLu5sI2b028PBLZ/I0BdOa+tGjJuwzR40c6fHvnFo3IRtpivXOSuxSHET5hGmDczVD99EWX66FR6c0pS26XsvLpqLKYqR2zUvT5URAvdtWso+3kQU3C7BFfcozRHmhntGkaUlng5EWjqmIRPmWm7fsD85jAh54cEU1ZxR+QxhmPhXWpzerRnT5A/7cFyA7mdL/w+3a8D53jV9wZz/hNqf5g7K0wW4Uiq+iM85hXDeKYTzTiGcdwrhvPMPzHbP93ypwssAAAAASUVORK5CYII="

export function AllegroIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `allegro-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
