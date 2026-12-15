import { Module } from "@medusajs/framework/utils"
import EmpikModuleService from "./service"
import { EMPIK_MODULE } from "./lib/constants"

/**
 * Empik module: the variants as Empik offers, the Empik orders imported into
 * Medusa, and the writers that send changes back, through the Empik
 * Marketplace (Mirakl) seller API.
 */
export { EMPIK_MODULE }
export type { EmpikPluginOptions } from "./lib/options"
export type { StatusResponse, ConnectionResponse } from "./lib/contract"

export default Module(EMPIK_MODULE, {
  service: EmpikModuleService,
})
