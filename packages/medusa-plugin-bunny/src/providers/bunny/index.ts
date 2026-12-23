import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import BunnyFileProviderService from "./service"

/**
 * The file provider of Bunny by Koda Plus, for Medusa's file module:
 *
 *   resolve: "@koda-plus/medusa-plugin-bunny/providers/bunny"
 */
export default ModuleProvider(Modules.FILE, {
  services: [BunnyFileProviderService],
})
