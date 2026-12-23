import { bunnyIntegration } from "../../../../../workflows/bunny/integration"

/** GET /admin/bunny/integration/attention?scope=products: photos that are gone, heavy or outside Bunny. */
export const GET = bunnyIntegration.attention
