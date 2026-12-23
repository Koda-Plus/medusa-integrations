import { createHmac, timingSafeEqual } from "node:crypto"
import { PRIVATE_LINK_SECONDS } from "./constants"

/**
 * Links to private files. The private zone has no public address, so Medusa
 * hands out a link to the plugin's own route, signed for one file, one action
 * and a short time. The key comes from the zone's password: it lives only on
 * the server, and a new password ends every old link.
 */
export type PrivateAction = "get" | "put"

const sign = (password: string, action: PrivateAction, key: string, expires: number): string =>
  createHmac("sha256", `koda-bunny-private:${password}`).update(`${action}\n${key}\n${expires}`).digest("base64url")

export function privateLink(backendUrl: string, password: string, action: PrivateAction, key: string, seconds = PRIVATE_LINK_SECONDS, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + seconds
  const q = new URLSearchParams({ key, expires: String(expires), signature: sign(password, action, key, expires) })
  return `${backendUrl}/bunny/private?${q}`
}

/** The file key when the link is genuine and still valid, otherwise null. */
export function readPrivateLink(password: string, action: PrivateAction, query: Record<string, unknown>, now = Date.now()): string | null {
  const { key, expires, signature } = query
  if (typeof key !== "string" || typeof expires !== "string" || typeof signature !== "string" || !/^\d{1,12}$/.test(expires)) return null
  const given = Buffer.from(signature)
  const wanted = Buffer.from(sign(password, action, key, Number(expires)))
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null
  return Number(expires) * 1000 > now ? key : null
}
