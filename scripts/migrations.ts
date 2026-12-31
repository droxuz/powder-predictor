import { readdirSync, readFileSync } from "node:fs";
import type { NeonQueryFunction } from "@neondatabase/serverless";

const SCHEMA_DIR = new URL("../src/sql-schema/", import.meta.url);

/** Splits a migration file into statements. Files must not use `;` at the end of a line inside a string. */
const statements = (text: string) =>
    text.replace(/^\s*--.*$/gm, "").split(/;\s*(?:\r?\n|$)/).map((s) => s.trim()).filter(Boolean);

/** Applies schema.sql to an empty database, then every migration that has not run yet. Safe to repeat. */
export async function migrate(sql: NeonQueryFunction<false, false>): Promise<string[]> {
    await sql`CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
    const done = new Set((await sql`SELECT name FROM schema_migrations`).map((r) => r.name));
    const [{ exists }] = await sql`SELECT to_regclass('public.hills') IS NOT NULL AS exists`;

    const files = readdirSync(new URL("migrations/", SCHEMA_DIR)).filter((f) => f.endsWith(".sql")).sort();
    const pending = [
        ...(exists ? [] : [{ name: "schema.sql", path: "schema.sql" }]),
        ...files.filter((f) => !done.has(f)).map((f) => ({ name: f, path: `migrations/${f}` })),
    ];
    for (const { name, path } of pending) {
        const body = statements(readFileSync(new URL(path, SCHEMA_DIR), "utf8"));
        await sql.transaction([
            ...body.map((s) => sql.query(s)),
            sql`INSERT INTO schema_migrations (name) VALUES (${name})`,
        ]);
    }
    return pending.map((p) => p.name);
}
