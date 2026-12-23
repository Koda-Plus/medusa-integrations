import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { DASHBOARD_URL } from "../../../modules/bunny/lib/constants"
import type { StatusResponse } from "../../../modules/bunny/lib/contract"
import { BunnyError, isBunnyError } from "../../../modules/bunny/lib/errors"
import { PANEL_EXTENSIONS } from "../../../modules/bunny/lib/names"
import { privateMode } from "../../../modules/bunny/lib/options"
import { providerActive } from "../../../modules/bunny/lib/provider-mark"
import { bunnyService, runtimeOf, type Scope } from "../../../workflows/bunny/runtime"

/* Only files named `route.ts` register routes; this one is a helper. */

export const query = (req: MedusaRequest): Record<string, unknown> => (req.query as Record<string, unknown> | undefined) ?? {}

export function strParam(value: unknown): string {
  const v = Array.isArray(value) ? value[0] : value
  return typeof v === "string" ? v.trim() : ""
}

export function intParam(value: unknown, fallback: number): number {
  const n = Number(strParam(value) || NaN)
  return Number.isFinite(n) ? Math.floor(n) : fallback
}

export const wantsFresh = (req: MedusaRequest): boolean => strParam(query(req).fresh) === "1"

export function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | "" {
  const v = strParam(value)
  return (allowed as readonly string[]).includes(v) ? (v as T) : ""
}

/** What the admin may know about the setup. Never the password, never the API key. */
export function buildStatus(scope: Scope): StatusResponse {
  const svc = bunnyService(scope)
  const configured = svc.isConfigured()
  /* The demo fills in its sample zone and address. */
  const o = configured ? runtimeOf(scope).o : svc.getOptions()
  return {
    mode: o.demo ? "demo" : configured ? "live" : "unconfigured",
    configured,
    missing: svc.missingOptions(),
    provider: providerActive(),
    options: {
      zone: o.zone,
      region: o.region,
      folder: o.folder,
      cdnUrl: o.cdnUrl,
      cdnAliases: o.cdnAliases,
      privateFiles: privateMode(o),
      backendUrl: o.backendUrl,
      apiKey: Boolean(o.apiKey),
      deleteOnlyOwn: o.deleteOnlyOwn,
      allowDelete: o.allowDelete,
      maxUploadBytes: o.maxUploadBytes,
      heavyBytes: o.heavyBytes,
      leaveHosts: o.leaveHosts,
      usageSources: o.usageSources.length,
      timeoutMs: o.timeoutMs,
    },
    extensions: PANEL_EXTENSIONS,
    dashboardUrl: DASHBOARD_URL,
  }
}

/** Runs the work of a route. A BunnyError keeps its code for the admin to translate; the rest is a plain 500, the details in the log. */
export async function respond<T>(req: MedusaRequest, res: MedusaResponse, work: () => Promise<T>, status = 200): Promise<void> {
  try {
    res.status(status).json(await work())
  } catch (err) {
    const svc = bunnyService(req.scope)
    const message = svc.mask(err instanceof Error ? err.message : String(err))
    if (isBunnyError(err)) {
      if (err.status >= 500) svc.getLogger().warn(`[bunny] ${req.method} ${req.path}: ${message}`)
      res.status(err.status).json({ type: "bunny_error", code: err.code, message, params: err.params })
      return
    }
    svc.getLogger().error(`[bunny] ${req.method} ${req.path} failed: ${message}`)
    res.status(500).json({ type: "unexpected_state", code: "unexpected", message: "Bunny by Koda Plus could not answer. The details are in the server log." })
  }
}

/**
 * The raw body up to a limit. A body that is too large is read to its end and
 * dropped: closing the connection early would show the browser a network
 * error instead of the reason.
 */
export async function readBody(req: MedusaRequest, limit: number): Promise<Buffer> {
  const parts: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size <= limit) parts.push(chunk as Buffer)
    else parts.length = 0
  }
  if (size > limit) throw new BunnyError("too_large", "The file is too large", 413, { mb: Math.round(limit / 1024 / 1024) })
  return Buffer.concat(parts)
}
