import { bunnyIntegration } from "../../../../workflows/bunny/integration"

/** GET /admin/bunny/integration: the koda.integration/1 manifest (who, mode, problems). */
export const GET = bunnyIntegration.manifest
