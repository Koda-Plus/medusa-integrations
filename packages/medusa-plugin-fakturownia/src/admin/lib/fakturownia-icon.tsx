import { useId, type SVGProps } from "react"

/**
 * The Fakturownia "F" in blue with its red dotted line, on a white tile with
 * a thin border, so the tile stays visible on a light background.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * Fakturownia and the Fakturownia logo are trademarks of their owner, used
 * here only to identify the invoicing service this integration connects to.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAABElJREFUeAHtml1sFFUUx/8zs7Mzu22XtWqklRSwQZrYFILVPpSA1g9aKaAgCUjSaPTBRDE8qOHNF2KCPhgTExsTVEizlRqMUrH1KxpiHySukMagtYiKBNkFarvd7sfs7FzP3qjBrnG/Zgcy3F8yD+fsnXv3vzN7z57/jsQIXEPIuMYQgt2OEOx2ihKcDh1EVJLoUHj8R8KEtOZtSKvfwjdnZnhuqnUlorofs1u383jPxz9BWjcAqTfEY+vsOZynOc7THNaPp3hu0ROHofSE0HdgnMfJF1/ma1z0BXj80ckLkO4+AKlrP6xcMTFNRFUNEa8O48goH7PiuU+hbHgHHXuOFiMFUjFlKfPhCKCqUJY1Q166BCfOxfHLVAKqLGP9bTcCiSSMw8M0xgvvQxvpY5QwdDwCXZXRurAWS27wwzoxDhaJ0hgP1K67EE+ZODQegYfG7mhvhEXrmO99APh88Kxsg9xwE4a/I8GUb6r3obWhDuz0aVjfT1CGQe19AGnTQij8O3SPhM0rFkLzFL5+UqV1OHe2JM3L5SYu+aR/5+YPyZuTBjAa8L/r/AeS+OHhcoRgu7Bs/qZYlj3zeVAlppMmHuwPI1irohKytH3fHNTwxrZW2EHVBI9SDR07GYVSp6EScruwGYlj26oGdN16PSqlaoL9XgWM6rRCddajSJibSqLkGvIXbDaNoL+yO+Vvqib4cuIk9pNnO6luonRoLwjoKlYtCsAOHBGMtIXO5iD8qoIrjTNlqcxbuRqIOux2hGC3IwS7HSHY7TgjmFo73VPeUpbNfowjPy2Veh09r4ep1Svt3c/OGRjZeSeCPjXnC9qCI4K91Dl9cepSGYYb0PPaMXz9fCfswhHBOfeRZSyUfHfyr4K9DYcjghNzGbywYTkyOfuiBKbJ8H9lcwu3d2Sb7mln2sOYgd333VLWxlXQ4y4RZ3Zpujrlmnp2d5aiDrsdIdjtCMFuRwh2O0Kw26ma4ISRhUzNAn9OI23CzF4dT1ZUTfAj7Y24Y1k9akyGxzctpz/EnOlTClG1h1pMauk8l7V0ObdDka/8n0ziKR63IwS7nTI8F1bYK7as+afk5/KnzUvkLWODSV1crTBNpPr3AUYK+lNPQtY09I+dIVOOYW1zPdoaa5CdmIR5LEyWDO3OfTvoFAuvHv0VKXIrd9+7FKoiI7VvP5DJwNt9P7C4CeGzMXz7Wwxeeu3RjkawmRmkB98Fkklou57m9s5Ln/8Mg+r5zjWLsYBKm3HofbB4HEpLC+SOdkxGEtwCNqj8PbO2qbAWVgSxTVvYhdoAm76nm8efTVxk6roBpvYOMnIUOVFFo0Nn6eERHq/e+xXTtg6xrr1jPDaOjLBITR2LBq77Z16sDzF0D7AvJy/xeKrtdhatWcBm+x7j8fY3jzN9y0HWsmuUx9kfJlhE1enQWHYmxnPSw0MMGwcZXQBWDKIsuR0h2O0IwW7nT3B9D9uZI5sCAAAAAElFTkSuQmCC"

export function FakturowniaIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `fakturownia-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
  return (
    <svg width={width} height={height} viewBox="0 0 192 192" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...props}>
      <defs>
        <clipPath id={id}>
          <rect width="192" height="192" rx="40" />
        </clipPath>
      </defs>
      <image href={TILE} width="192" height="192" clipPath={`url(#${id})`} />
      <rect x="0.75" y="0.75" width="190.5" height="190.5" rx="39.25" fill="none" stroke="#000000" strokeOpacity="0.1" strokeWidth="1.5" />
    </svg>
  )
}
