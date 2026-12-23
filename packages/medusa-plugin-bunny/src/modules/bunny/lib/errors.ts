export type BunnyErrorCode =
  | "not_configured"
  | "unreachable"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "invalid_path"
  | "invalid_type"
  | "too_large"
  | "empty"
  | "is_folder"
  | "outside_folder"
  | "in_use"
  | "in_orders"
  | "usage_unknown"
  | "foreign_file"
  | "delete_off"
  | "private_off"
  | "rate_limited"
  | "copy_refused"
  | "bunny_error"

/** An error with a code the admin translates; the message is English and safe to show (no key, no password). */
export class BunnyError extends Error {
  readonly code: BunnyErrorCode
  readonly status: number
  readonly params: Record<string, string | number>
  constructor(code: BunnyErrorCode, message: string, status = 502, params: Record<string, string | number> = {}) {
    super(message)
    this.name = "BunnyError"
    this.code = code
    this.status = status
    this.params = params
  }
}

export const isBunnyError = (e: unknown): e is BunnyError => e instanceof Error && e.name === "BunnyError"
