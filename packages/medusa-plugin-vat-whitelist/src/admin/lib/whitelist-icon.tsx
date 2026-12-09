import { useId, type SVGProps } from "react"

/**
 * The VAT Whitelist tile: a white magnifier with a check, on red.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAABDZJREFUeAHtmjtMG0EQhsdRSrvHqTE1pEoBTk3oiEB0EYEOYZKKQEiHUNIhEB0YJRXBgg6TGlJDauweersn++ty4m5u17u3u0fw45cQcH7cfbszszOzm7t/NX5PfaRn1GcaAPe6BsC9rgFwr+s5ZamREtHoKNGLIlE+H3/t9pao2SS6aQZ/P5L8A78cI3ozSVSeICrkzT7TaBBd/SH6WcscPuct0wLownzw20Vn50QHh5mBuwMXhblurLmDcu1XA3DPcgOG2W6sq0231Sa6uAxm6+7u4Tr8GQNVGu48UDD11c9eZ9seeFGY78J7+WuAhD9eXZNWGCwMHL6rOJR8/VYM1FLFG7QdsAoWgJtbwUPaaGpSDu4ROj0wZuPbVvL69q6Y1WNyFmBXBNzrifh1QL+bD9zEQekSD/jdh0r8Gh4Ao+8DFgLYp/VkwMJAIF44Kh3wynLS3JaWzXw1rRClEQeignVhjXeQOTBuxM1sX8xCo0mZaXtHZGKN+LWPFfOERiJz4EUWpBCJD6qUuWDeUb/FkjY7Q7YyA8ZayU0Zo/8Ygk8fs/gwN0u2MgPmfoP0z3bpUX0/0lIERZmOaslZtszszIDLzHfr5+RNWNO/rAcu86Mq98+2gK3X49fK42QjPTBGMvoQmFlfUZknMJi5McXMXfyO/18uk430wMh3o2o0yItk2RoGU/X9PFojplhEaz0wD1Y3GuBCQe2LoWSw8NHVNXVsgFnz1DJfoLTSAyc6FR2CFcz/RETUU/GztyOfARUsEhjdms7vLSs2NPLb00KkDSEBz6FdYD3JLzD3v1LpAfoJwEJ+e1pINRE9o6YG6JNa0rz/Ayykn2HuNyPD6ve2/0Hwz/iCxeB1ejYDpQfmN5W9XwYdyhYWkT86cLKobSA98DVLMngiIpMK2sWMx0bj/9/Y5QNmM8xH0qQm5dCuPjvF7olqzUJmUZrnzjy3Vgmw06KUmxbVzdsZe1iYMy8WMgU+Yp2HcHfBVLAQl14UOi1RIZe3rNbMgBEgztgsO3YejCXrtDg06M0TD3Q3eE36dYsylaxpCFN2qNbMgWWdh3A/KQsBVpaPO3Za0qWWyKT46KJwX6mQV4WwibbSrnOnJX0uLdtZmBMR+LSmLwtNhOXne1VeCbVb5Cq7rRY8zN6u/KHQT67/Sp8FmW63YsDP7FtM9ptpnaAhPNTlZbDR3VLMDCxiYjyIwmmacg7QbtulgEXJN6VZk1E2RiM8AtFQsfOyhvdj+YEZy7ZYLKH9nABQ7frZiu9C4vs9Qee8Hi51BQfowaF8nfUEncvkNG2YeqLjOdKhnITZwtyRTKANqwt0HqBzmR8fVvmrrAozkSN0rivPS6ugsU+tSTu78yQeZnJTkscbVHDde/RQBm2wK5Lt0cOsBWgEPjQkcCyKnxiQqDt92EGD48O9rgFwr2sA3OvqO+C/71nDztkX9a8AAAAASUVORK5CYII="

/** The red of the tile, for accents that have to match the icon. */
export const WHITELIST_COLOR = "#FF383C"

export function WhitelistIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `whitelist-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
