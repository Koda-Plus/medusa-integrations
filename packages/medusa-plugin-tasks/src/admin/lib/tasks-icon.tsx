import { useId, type SVGProps } from "react"

/**
 * The Tasks mark of Koda Plus: a white checklist on olive green.
 *
 * Since 14 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
export const TASKS_COLOR = "#998D00"

const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAAuxJREFUeAHtms9rE0EUx19EWg+NFqoX8ZCCROgPsI2X9LS91F78dRE8tYJ361/Q+gdI41EQGhEUBKnixZ5MTzk1FmIFi2KgoqAUtOnBeNH5Ll272WSzs9m3ye5kPpeFzZDkk5k3b97bJB7co7/UQxyhHkMLq44WVh0trDpaWHW0sOpoYdU5SiFy8tR52tur0J/az6av9/UPmmM4+PqlIDUuFOGB4ym6dP0NJcW1KoRfPZumfXG1kzp7lWYurxIXH7bytL5203Mc+5K2ywJch4Wck7HJ28TJudH5/5/ZClZhp6zF7vfNhrHfdtaJE6ykqmMVNYNtSbvJbhTvNo2vjeISVX9VKHkiRRxsiyUtg5Qwll8mu2TG4drLaw3x2EoWYq5f8n2eOo3nksZOOmXkqF9ch8SOCrEBm1i7st1CKoZrvw/TSvJAEKJxkwUJma5lemSejNmVunvWBhEnWSAVw1as2aWbpYCoywLptATpwmv3xB4HWeArD7tJx0UW+M7D1vLOTC2aO3hJyJZLOYoLiSCPWpCqai6FQVQJdNIKIouUhk1Q5vzrBaoxhFXl4wvPsaGWh624kF2k02cM4sK4uEJPdgqupahF1xoAiP9uvF/XZrhYuEN9xwZZljR4V7rvObsgEebzYasBECVCmWEsr5krq2aMQvj54wmpX78TsMcwZFFQWBsSZhndiKjAKmzJDjkacyj0owKbsJusmR8/eefHTiElnB6Zoxu3Ppu5bqDJrtpKNmpnbKmOhzGbN2MxLWLR2fGIkywI1PGImyyQysPjEwuUnV6uu1c9eKIQJ1kglYfLb3PmqSgjzr8WHB2PsckFs+LiAE8e9jn70paIXbr+dX+yWWOZxoUwF+nROXr6cNhznK+0BCGINd73v4y5ztD295MpIHznYad0uzG7vfWIOCmHXTwg9vCLBikOMCscM41GxO6PTamxbRcP+JCg7R3ZB2Cc6L88qI4WVh0trDpaWHW0sOpoYdXpOeF/sYU6gPnm5g0AAAAASUVORK5CYII="

export function TasksIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `tasks-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
