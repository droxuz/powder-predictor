import { neon, neonConfig } from "@neondatabase/serverless";

// Set only for local development, see scripts/local-db.ts.
if (process.env.NEON_LOCAL_PROXY) neonConfig.fetchEndpoint = process.env.NEON_LOCAL_PROXY;

export const sql = neon(process.env.DATABASE_URL!);
