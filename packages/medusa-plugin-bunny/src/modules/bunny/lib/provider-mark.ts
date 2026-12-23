/**
 * The file provider lives in the container of Medusa's file module, out of
 * reach of the plugin's routes. It leaves a mark here, so the admin can say
 * whether new product photos already go to Bunny.
 */
const KEY = Symbol.for("koda.bunny.provider/1")
type Marked = { [KEY]?: { active: boolean } }

export function announceProvider(mark: { active: boolean }): void {
  ;(globalThis as Marked)[KEY] = mark
}
export const providerActive = (): boolean => Boolean((globalThis as Marked)[KEY]?.active)
