import { defineMiddlewares } from "@medusajs/framework/http"
import { writeGuard } from "../modules/empik/lib/kit-guards"

/**
 * Admin writes of this plugin need JSON or the `x-koda-request` header
 * (kit writeGuard), so a cross-site form cannot trigger them.
 *
 * When this plugin's code is copied into an app (the Koda Plus demo), this
 * file becomes `src/api/empik-middlewares.ts`: spread its `routes` into the
 * app's own `src/api/middlewares.ts`.
 */
export default defineMiddlewares({
  routes: [
    { matcher: "/admin/empik*", middlewares: [writeGuard()] },
    /* An 8 MB invoice in base64. */
    { matcher: "/admin/empik/orders/:id/invoice", method: ["POST"], bodyParser: { sizeLimit: "12mb" } },
  ],
})
