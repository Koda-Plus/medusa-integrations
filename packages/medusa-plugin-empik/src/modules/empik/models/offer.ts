import { model } from "@medusajs/framework/utils"

/**
 * ONE VARIANT AS AN EMPIK OFFER. Empik knows it by the shop SKU, which is
 * the variant's SKU, so `key` is the SKU (or `variant:<id>` for a variant
 * without one, which never goes out). A changed SKU is another offer: the
 * old row goes to quantity 0, the new one starts over.
 *
 * `price`, `quantity` and `content_hash` are what Empik last CONFIRMED,
 * from an import without an error line or from the offer list, never what
 * was only sent.
 */
const EmpikOffer = model
  .define("empik_offer", {
    id: model.id({ prefix: "eofr" }).primaryKey(),
    key: model.text(),
    sku: model.text().nullable(),
    ean: model.text().nullable(),
    variant_id: model.text(),
    product_id: model.text(),
    title: model.text(),
    state: model.text().default("pending"),
    problems: model.json().nullable(),
    /* `plugin` or `adopted` (made outside the plugin: only quantity and price are ever sent). */
    origin: model.text().nullable(),
    /* Empik has this offer. */
    listed: model.boolean().default(false),
    offer_id: model.text().nullable(),
    /* What buyers see, and why not, from the offer list. */
    active: model.boolean().nullable(),
    inactivity: model.json().nullable(),
    content_hash: model.text().nullable(),
    /* `{ amount, currency_code }` in major units: a json value, because `model.number` is an integer. */
    price: model.json().nullable(),
    quantity: model.number().nullable(),
    /* The product card: `found` or `missing` for the EAN in `card_ean`. */
    card: model.text().nullable(),
    card_ean: model.text().nullable(),
    card_checked_at: model.dateTime().nullable(),
    /* What Empik refused last, and until when the same values are not sent again. */
    refused_hash: model.text().nullable(),
    retry_at: model.dateTime().nullable(),
    last_error: model.text().nullable(),
    synced_at: model.dateTime().nullable(),
    demo: model.boolean().default(false),
  })
  .indexes([
    { name: "IDX_empik_offer_key_unique", on: ["key", "demo"], unique: true, where: "deleted_at IS NULL" },
    { name: "IDX_empik_offer_product", on: ["product_id"], where: "deleted_at IS NULL" },
    { name: "IDX_empik_offer_state", on: ["state"], where: "deleted_at IS NULL" },
  ])

export default EmpikOffer
