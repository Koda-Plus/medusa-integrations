import { useId, type SVGProps } from "react"

/**
 * The InPost mark in yellow on the violet of InPost Von Halsky.
 *
 * Since 8 December 2026 the panel shows the tile Koda Plus draws for the
 * plugin itself (a 60 px PNG embedded as a data URI, so the plugin ships no
 * raster files), clipped to the rounded square of the other Koda Plus icons
 * (rx 40 on a 192 viewBox). Shown in the admin sidebar, on the plugin's page
 * and in its widgets.
 *
 * InPost, Von Halsky and their logos are trademarks of InPost S.A., used here
 * only to identify the marketplace this integration connects to.
 */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAABBdJREFUeAHtWj9ME1Ec/lUdQF1aiWiBhRoYBDUKiSWBQRAXUTaJaMRBE01MFBYTNTHGGBcxcWFxgEGDTBBYqOAAiR1gQIEBk3ZBSCQCi1o2fd+jj7w7IFDv7veatl9C4K5Hc9/7/f/e83WcjvylLMIeyjLkCGc6coQzHSyEa+v7yX/oB6UDWAgvzpfSnY6HaUGahXDs2wlaXS5MC9JsMTzxuYECgixI5+//TabARngy2iAtDdKNF9+RKbBm6d7uB5T4c0AmsVDZVzIBVsKI44G+2/Lvxqb3ZALsdXgyep4ig63SwiasvI8MIDLUSonEQQqVT8u45oQRwsD46GXK2yJb417lqSgFi+NyQfLzf9GKCIWZqbNycVDTncARYbxcdfgjLX4vpdhc6pZaEwlMAfW5rn6AqsT3oWwhuY2PNtPYp2bLc07hiDBeJDZXSW13n0tLzH6pobHRS8IKoV1/BxatTmRtvVSB6LBwezeJKvjcUDz8yYYikOyikJiGB6/KrLzT/2Gxiopj8hpW7e3poFnhvl5hb83R60/JIdZEAoJVAH/Bksy+cE/y0bZJSS1S4ZF5eY04ffvmGcU9TmKuEFYAuZmpsHTpYEmcKkTyQTzOzZ6xPGf3CKDr1UuRC3YfCv8L17M03HgyWihbyaBwVWTa4yejIr7DG8+0tL22kEUzwkEW8LQsgYSdSFV4xNJw4HMVDhxg77Qam6yDQ2/3feIEK2FYV3fl9UaCx5UVWAlX14xYridEnHODjTCytX1YQNPCDTbCwZKY5RpNxk6NiRdgIxwILFmuTZAFUi5LapopLZumItFcoIdWwhxIoGPCRLMgB4rKDWL+Aqt4Z0rMS9nCIJgnfvAb0F8c95GFsSj4HDOvQsI2CGwV0xzwcW2XVouSdKWt03IP3oCWktO92WJ4ZfnwpntKtuW0NBvh7XplRRr9NQfYJB7EMDor3ZrqHgYNTFkcYNW0oEvZB4furifECdbWEkqInq1NSLWshEE2MnTNco9bkPeUMNpJ+7YK5Fld9sFneIYLrhNG04GZ99GLm9T++J4Q6OKbdC3sMa1otReKpb3X9gquNh4gWnuuf0NXxg7DdmqGXdfiakJck2l1uRUWhRV3I9PqpLFIH3raPS1RjglDqMNLA8jCakskFcCldelH7jiIWPfC2o4Jo0dG27ggaqqTnQJY+4IgXpVUReDiCAl94nIDPpNnLVWs60DSqxCy7jGRvSHqw4PQoMBzZoTUu/rTGXljhGFJxC72ijlh5GAa4rXlRqc86MINdsK1yZ1CdZSJG6yE/doJnoG+W2QCrITVGS2UL24BXoGNsNp1QLnB3rEpsBFGojKhYdnBQjhUvj4tmSYLsBDGiZx0IAuwSDyc+787IXciPtORI5zpyDrC/wDCbdpK4rZdkwAAAABJRU5ErkJggg=="

/** The violet of the tile, for accents that have to match the icon. */
export const VONHALSKY_COLOR = "#7332BA"

export function VonHalskyIcon({ width = 15, height = 15, ...props }: SVGProps<SVGSVGElement>) {
  /* One clip id per rendered icon: two icons on a page must not share one. */
  const id = `vonhalsky-tile-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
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
