import { model } from "@medusajs/framework/utils"

/**
 * ONE FILE SENT TO EMPIK (offers, stock or prices) and its result. Empik
 * works through it later, so the lines wait here until the import ends;
 * then each offer row learns its own result and the lines are dropped.
 */
const EmpikImport = model
  .define("empik_import", {
    id: model.id({ prefix: "eimp" }).primaryKey(),
    kind: model.text(),
    remote_id: model.text(),
    /* pending, done (with or without refused lines) or failed (the whole file). */
    status: model.text().default("pending"),
    /* `[{ row_id, sku, price?, quantity?, content_hash? }]` while pending. */
    lines: model.json().nullable(),
    line_count: model.number().default(0),
    refused: model.number().default(0),
    last_error: model.text().nullable(),
    submitted_at: model.dateTime(),
    finished_at: model.dateTime().nullable(),
    demo: model.boolean().default(false),
  })
  .indexes([{ name: "IDX_empik_import_status", on: ["status"], where: "deleted_at IS NULL" }])

export default EmpikImport
