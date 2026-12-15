import { model } from "@medusajs/framework/utils"

/**
 * ONE EMPIK ORDER AS THE PLUGIN SEES IT: its Empik id and state, the
 * Medusa order made from it (once), and what blocks it. No personal data:
 * the address, e-mail and phone are read from Empik at import time and the
 * Medusa order holds them after that.
 *
 * `empik_order_id` is unique, so two processes can never import one order
 * twice (the claim, import-claim.ts, writes here first).
 */
const EmpikOrder = model
  .define("empik_order", {
    id: model.id({ prefix: "eord" }).primaryKey(),
    empik_order_id: model.text(),
    /* The Empik account it was read from (store.ts, accountOf): staging orders never mix with production. */
    account: model.text().nullable(),
    state: model.text().default("new"),
    empik_state: model.text().nullable(),
    /* `{ amount, currency_code }` in major units, as Empik sent it. */
    total: model.json().nullable(),
    items: model.number().default(0),
    /* What was bought, never who: `[{ line_id, sku, name, quantity, unit_price }]`. */
    lines: model.json().nullable(),
    /* `{ name, code, price, cod, point }`: no address. */
    delivery: model.json().nullable(),
    /* `[{ id, rma, state, reason, quantity, created_at }]` */
    returns: model.json().nullable(),
    /* A return waits for a person (counted on the board). */
    return_open: model.boolean().default(false),
    medusa_order_id: model.text().nullable(),
    problems: model.json().nullable(),
    last_error: model.text().nullable(),
    attempts: model.number().default(0),
    ordered_at: model.dateTime().nullable(),
    ship_by: model.dateTime().nullable(),
    empik_updated_at: model.dateTime().nullable(),
    demo: model.boolean().default(false),
    /* The import claim: one statement takes it, the token writes the result. */
    import_claim: model.text().nullable(),
    import_lease_until: model.dateTime().nullable(),
    import_next_at: model.dateTime().nullable(),
    imported_at: model.dateTime().nullable(),
    /* What Empik learned and what waits (order-input.ts, EmpikWrites), merged in SQL. */
    empik_writes: model.json().nullable(),
    writes_due: model.boolean().default(false),
    cancel_handled_at: model.dateTime().nullable(),
  })
  .indexes([
    { name: "IDX_empik_order_empik_id_unique", on: ["empik_order_id"], unique: true, where: "deleted_at IS NULL" },
    { name: "IDX_empik_order_state", on: ["state"], where: "deleted_at IS NULL" },
    { name: "IDX_empik_order_medusa", on: ["medusa_order_id"], where: "deleted_at IS NULL" },
    { name: "IDX_empik_order_writes_due", on: ["writes_due"], where: "deleted_at IS NULL AND writes_due = true" },
  ])

export default EmpikOrder
