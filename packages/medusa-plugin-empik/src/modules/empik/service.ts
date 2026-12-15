import { MedusaService } from "@medusajs/framework/utils"
import type { Logger } from "@medusajs/framework/types"
import EmpikImport from "./models/import"
import EmpikOffer from "./models/offer"
import EmpikOrder from "./models/order"
import EmpikWriter from "./models/writer"
import { resolveOptions, type EmpikPluginOptions, type ResolvedEmpikOptions } from "./lib/options"

type InjectedDependencies = {
  logger: Logger
}

/**
 * Empik module service: generated CRUD for the tables plus the resolved
 * options. Nothing else.
 *
 * THE SERVICE STAYS THIN ON PURPOSE. The Empik client, the catalog sync and
 * the order import live in `lib/*` and `workflows/*` and call the generated
 * methods from OUTSIDE the service, through the container (own methods that
 * call `this.listX()` break when the module runs as app code).
 *
 * MISSING OPTIONS NEVER BREAK THE BOOT: every option has a default, and the
 * log says once what is still missing.
 */
class EmpikModuleService extends MedusaService({
  EmpikOffer,
  EmpikImport,
  EmpikOrder,
  EmpikWriter,
}) {
  protected readonly logger_: Logger
  protected readonly options_: ResolvedEmpikOptions

  constructor(deps: InjectedDependencies, options?: EmpikPluginOptions) {
    // eslint-disable-next-line prefer-rest-params
    super(...(arguments as unknown as [InjectedDependencies]))
    this.logger_ = deps.logger
    this.options_ = resolveOptions(options)
    const o = this.options_
    if (o.demo) this.logger_.info("[empik] Demo mode: the Empik API is simulated, rows are flagged demo. Nothing reaches Empik.")
    if (o.environmentRejected) this.logger_.warn("[empik] environment is neither production nor staging: nothing is sent to Empik until it is fixed (never production instead).")
    else if (o.sandbox && !o.demo) this.logger_.info(`[empik] Talking to ${new URL(o.baseUrl).host}, not production.`)
    if (!o.demo && !o.apiKey) this.logger_.info("[empik] No apiKey: nothing is sent to or read from Empik until one is set.")
  }

  getOptions(): ResolvedEmpikOptions {
    return this.options_
  }

  getLogger(): Logger {
    return this.logger_
  }

  isDemo(): boolean {
    return this.options_.demo
  }
}

export default EmpikModuleService
