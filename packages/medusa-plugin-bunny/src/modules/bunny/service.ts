import type { Logger } from "@medusajs/framework/types"
import { missingOptions, resolveOptions, type BunnyPluginOptions, type ResolvedBunnyOptions } from "./lib/options"

type InjectedDependencies = {
  logger: Logger
}

/**
 * Bunny module service: the resolved options and nothing else. No tables:
 * the files live on Bunny, their use is read from the store's own products.
 * The work is in `src/workflows/bunny` and can be called from your code.
 *
 * A missing option never breaks the boot: the admin page shows the setup.
 */
class KodaBunnyModuleService {
  protected readonly logger_: Logger
  protected readonly options_: ResolvedBunnyOptions

  constructor(deps: InjectedDependencies, options?: BunnyPluginOptions) {
    this.logger_ = deps.logger
    this.options_ = resolveOptions(options)
    const missing = this.missingOptions()
    if (this.options_.demo) {
      this.logger_.info("[bunny] Demo mode: sample files made from the store's product photos, no requests to Bunny.")
    } else if (missing.length) {
      this.logger_.info(`[bunny] Waiting for configuration: ${missing.join(", ")}. The admin page shows the setup.`)
    } else {
      this.logger_.info(`[bunny] Storage zone ${this.options_.zone}${this.options_.folder ? `, folder ${this.options_.folder}` : ""}.`)
    }
  }

  /** Resolved options WITH the password and the API key. Server side only, never send to the admin. */
  getOptions(): ResolvedBunnyOptions {
    return this.options_
  }

  getLogger(): Logger {
    return this.logger_
  }

  isDemo(): boolean {
    return this.options_.demo
  }

  isConfigured(): boolean {
    return this.missingOptions().length === 0
  }

  missingOptions(): string[] {
    return missingOptions(this.options_)
  }

  /** Cuts the password and the key out of a text for logs and the admin. */
  mask(text: unknown): string {
    let out = String(text ?? "")
    for (const secret of [this.options_.password, this.options_.apiKey, this.options_.privateZone?.password ?? ""]) {
      if (secret.length >= 6) out = out.split(secret).join("***")
    }
    return out
  }
}

export default KodaBunnyModuleService
