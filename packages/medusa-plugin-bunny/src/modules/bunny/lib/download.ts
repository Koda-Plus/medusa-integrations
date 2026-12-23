import { lookup } from "node:dns/promises"
import { isIP } from "node:net"
import { MAX_COPY_BYTES } from "./constants"
import { BunnyError } from "./errors"

/**
 * Reads a product photo from the host it lives on today, to copy it to Bunny.
 *
 * The address comes from the product, so whoever may edit products chooses
 * what this server asks for. Only public hosts are read (no private ranges,
 * no cloud metadata address), every redirect is checked again, and the answer
 * has to be a picture. The one exception is the store's own backend, where
 * Medusa's local file storage lives.
 */

function privateIp(ip: string): boolean {
  /* An IPv4 address written as IPv6: "::ffff:10.0.0.1", or "::ffff:a00:1" once URL has read it. */
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(ip)
  const parts = mapped ? [parseInt(mapped[1], 16), parseInt(mapped[2], 16)] : null
  const v4 = parts ? [parts[0] >> 8, parts[0] & 255, parts[1] >> 8, parts[1] & 255].join(".") : ip.replace(/^::ffff:/i, "")
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number)
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19))
  }
  const v6 = ip.toLowerCase()
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("ff") || v6.startsWith("64:ff9b:")
}

export async function assertPublicHost(url: URL): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, "")
  const refuse = () => new BunnyError("copy_refused", "The photo's address does not lead to a public server", 422)
  if (url.protocol !== "https:" && url.protocol !== "http:") throw refuse()
  if (url.username || url.password) throw refuse()
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address)
  if (!ips.length) throw new BunnyError("copy_refused", "The photo's server was not found", 422)
  if (ips.some(privateIp)) throw refuse()
}

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif", "image/svg+xml": "svg" }

export async function downloadImage(address: string, options: { backendUrl: string; timeoutMs: number }): Promise<{ content: Buffer; type: string; extension: string }> {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    throw new BunnyError("copy_refused", "The photo has no full address", 422)
  }
  const own = options.backendUrl ? new URL(options.backendUrl).origin : ""
  let res: Response | null = null
  for (let hop = 0; hop < 4; hop += 1) {
    if (url.origin !== own) await assertPublicHost(url)
    try {
      res = await fetch(url, { redirect: "manual", headers: { accept: "image/*" }, signal: AbortSignal.timeout(options.timeoutMs) })
    } catch {
      throw new BunnyError("copy_refused", "The photo's server does not answer", 502)
    }
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null
    if (!next) break
    url = new URL(next, url)
    res = null
  }
  if (!res) throw new BunnyError("copy_refused", "The photo's address redirects too many times", 422)
  if (!res.ok) throw new BunnyError("copy_refused", `The photo's server answered HTTP ${res.status}`, 422)
  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase()
  const extension = TYPES[type]
  if (!extension) throw new BunnyError("copy_refused", "The address does not return a picture", 422)
  if (Number(res.headers.get("content-length")) > MAX_COPY_BYTES) throw new BunnyError("too_large", "The photo is too large to copy", 413)
  const parts: Buffer[] = []
  let size = 0
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length
    if (size > MAX_COPY_BYTES) throw new BunnyError("too_large", "The photo is too large to copy", 413)
    parts.push(Buffer.from(chunk))
  }
  if (!size) throw new BunnyError("empty", "The photo is empty", 422)
  return { content: Buffer.concat(parts), type, extension }
}
