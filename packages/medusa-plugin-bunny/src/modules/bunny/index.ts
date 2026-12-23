import { Module } from "@medusajs/framework/utils"
import KodaBunnyModuleService from "./service"
import { BUNNY_MODULE } from "./lib/constants"

/**
 * Bunny module of Bunny by Koda Plus: the options. No tables, no links, no
 * jobs. The file provider is separate: `providers/bunny`.
 *
 * Registered under `koda_bunny`: see `lib/constants.ts`.
 */
export { BUNNY_MODULE }
export type { BunnyPluginOptions, UsageSourceEntry } from "./lib/options"
export type { FileDto, FilesResponse, FileUse, OverviewResponse, ProductPhotosDto, StatusResponse } from "./lib/contract"

export default Module(BUNNY_MODULE, {
  service: KodaBunnyModuleService,
})
