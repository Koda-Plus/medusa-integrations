import { defineMiddlewares } from "@medusajs/framework/http"
import { writeGuard } from "../modules/bunny/lib/kit-guards"

export default defineMiddlewares({
  routes: [
    { matcher: "/admin/bunny*", middlewares: [writeGuard()] },
    /* These two read the body themselves, with their own limit. */
    { matcher: "/admin/bunny/files", methods: ["PUT"], bodyParser: false },
    { matcher: "/bunny/private", methods: ["PUT"], bodyParser: false },
  ],
})
