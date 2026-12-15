import { empikIntegration } from "../../../../workflows/empik/integration"

/** GET /admin/empik/integration: the koda.integration/1 manifest (who, mode, writers, widgets). */
export const GET = empikIntegration.manifest
