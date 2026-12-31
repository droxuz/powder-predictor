// A local Postgres that speaks Neon's HTTP protocol. Run: node scripts/local-db.ts [data folder]
// Then start the app with NEON_LOCAL_PROXY=http://127.0.0.1:5488/sql and any postgres:// DATABASE_URL.
import { createServer } from "node:http";
import { PGlite } from "@electric-sql/pglite";
import { neonHandler } from "./pglite-neon.ts";

const handle = neonHandler(await PGlite.create(process.argv[2]));
const port = Number(process.env.LOCAL_DB_PORT ?? 5488);

createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const reply = await handle(body);
    res.writeHead(reply.status, { "Content-Type": "application/json" }).end(await reply.text());
}).listen(port, "127.0.0.1", () => console.log(`Local database on http://127.0.0.1:${port}/sql`));
