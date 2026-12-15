import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * Tables of the Empik module: the offers (one per variant), the files sent
 * to Empik, the orders and the writers. Idempotent: `if not exists`
 * everywhere, so a second run changes nothing.
 *
 * THE NAME IS UNIQUE ACROSS ALL KODA PLUS PACKAGES AND THE DEMO STORE:
 * Medusa records executed migrations by name alone.
 */
const STAMPS = `
        "created_at" timestamptz not null default now(),
        "updated_at" timestamptz not null default now(),
        "deleted_at" timestamptz null,`

export class Migration20261215180000 extends Migration {
  async up(): Promise<void> {
    this.addSql(`
      create table if not exists "empik_offer" (
        "id" text not null,
        "key" text not null,
        "sku" text null,
        "ean" text null,
        "variant_id" text not null,
        "product_id" text not null,
        "title" text not null,
        "state" text not null default 'pending',
        "problems" jsonb null,
        "origin" text null,
        "listed" boolean not null default false,
        "offer_id" text null,
        "active" boolean null,
        "inactivity" jsonb null,
        "content_hash" text null,
        "price" jsonb null,
        "quantity" integer null,
        "card" text null,
        "card_ean" text null,
        "card_checked_at" timestamptz null,
        "refused_hash" text null,
        "retry_at" timestamptz null,
        "last_error" text null,
        "synced_at" timestamptz null,
        "demo" boolean not null default false,${STAMPS}
        constraint "empik_offer_pkey" primary key ("id")
      );
    `)
    this.addSql(`create unique index if not exists "IDX_empik_offer_key_unique" on "empik_offer" ("key", "demo") where "deleted_at" is null;`)
    this.addSql(`create index if not exists "IDX_empik_offer_product" on "empik_offer" ("product_id") where "deleted_at" is null;`)
    this.addSql(`create index if not exists "IDX_empik_offer_state" on "empik_offer" ("state") where "deleted_at" is null;`)

    this.addSql(`
      create table if not exists "empik_import" (
        "id" text not null,
        "kind" text not null,
        "remote_id" text not null,
        "status" text not null default 'pending',
        "lines" jsonb null,
        "line_count" integer not null default 0,
        "refused" integer not null default 0,
        "last_error" text null,
        "submitted_at" timestamptz not null,
        "finished_at" timestamptz null,
        "demo" boolean not null default false,${STAMPS}
        constraint "empik_import_pkey" primary key ("id")
      );
    `)
    this.addSql(`create index if not exists "IDX_empik_import_status" on "empik_import" ("status") where "deleted_at" is null;`)

    this.addSql(`
      create table if not exists "empik_order" (
        "id" text not null,
        "empik_order_id" text not null,
        "account" text null,
        "state" text not null default 'new',
        "empik_state" text null,
        "total" jsonb null,
        "items" integer not null default 0,
        "lines" jsonb null,
        "delivery" jsonb null,
        "returns" jsonb null,
        "return_open" boolean not null default false,
        "medusa_order_id" text null,
        "problems" jsonb null,
        "last_error" text null,
        "attempts" integer not null default 0,
        "ordered_at" timestamptz null,
        "ship_by" timestamptz null,
        "empik_updated_at" timestamptz null,
        "demo" boolean not null default false,
        "import_claim" text null,
        "import_lease_until" timestamptz null,
        "import_next_at" timestamptz null,
        "imported_at" timestamptz null,
        "empik_writes" jsonb null,
        "writes_due" boolean not null default false,
        "cancel_handled_at" timestamptz null,${STAMPS}
        constraint "empik_order_pkey" primary key ("id")
      );
    `)
    this.addSql(`create unique index if not exists "IDX_empik_order_empik_id_unique" on "empik_order" ("empik_order_id") where "deleted_at" is null;`)
    this.addSql(`create index if not exists "IDX_empik_order_state" on "empik_order" ("state") where "deleted_at" is null;`)
    this.addSql(`create index if not exists "IDX_empik_order_medusa" on "empik_order" ("medusa_order_id") where "deleted_at" is null;`)
    this.addSql(`create index if not exists "IDX_empik_order_writes_due" on "empik_order" ("writes_due") where "deleted_at" is null and "writes_due" = true;`)

    this.addSql(`
      create table if not exists "empik_writer" (
        "id" text not null,
        "armed" boolean not null default false,
        "mode" text null,
        "changed_by" text null,
        "changed_by_id" text null,
        "changed_at" timestamptz null,
        "failure_streak" integer not null default 0,
        "last_failure" text null,
        "last_failure_at" timestamptz null,
        "tripped_at" timestamptz null,
        "trip_reason" text null,
        "last_success_at" timestamptz null,
        "last_run_at" timestamptz null,
        "cursor" text null,
        "lease_token" text null,
        "lease_until" timestamptz null,${STAMPS}
        constraint "empik_writer_pkey" primary key ("id")
      );
    `)
  }

  async down(): Promise<void> {
    for (const t of ["empik_writer", "empik_order", "empik_import", "empik_offer"]) this.addSql(`drop table if exists "${t}" cascade;`)
  }
}
