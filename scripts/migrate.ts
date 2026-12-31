// Run: MIGRATE_DATABASE_URL=<local or Neon branch URL> node scripts/migrate.ts
// It reads MIGRATE_DATABASE_URL, never DATABASE_URL, so it cannot reach production by accident.
import { neon, neonConfig } from "@neondatabase/serverless";
import { migrate } from "./migrations.ts";

const url = process.env.MIGRATE_DATABASE_URL;
if (!url) throw new Error("Set MIGRATE_DATABASE_URL to a local or Neon branch database.");
if (process.env.NEON_LOCAL_PROXY) neonConfig.fetchEndpoint = process.env.NEON_LOCAL_PROXY;

const applied = await migrate(neon(url));
console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Nothing to apply.");
