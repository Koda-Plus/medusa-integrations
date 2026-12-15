import { empikIntegration } from "../../../../../workflows/empik/integration"

/** GET /admin/empik/integration/summary?entity=order|product&id= (or ids=, up to 50): one line per Empik order or product. */
export const GET = empikIntegration.summary
