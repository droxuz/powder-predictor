import { PGlite } from "@electric-sql/pglite";
import { neonConfig } from "@neondatabase/serverless";
import { sql } from "@/db-connection/db";
import { migrate } from "../../scripts/migrations";
import { neonHandler } from "../../scripts/pglite-neon";

type Handle = ReturnType<typeof neonHandler>;

/** Sends every query of the app's real Neon client to this in-process Postgres. */
export function pointClientAt(handle: Handle) {
    neonConfig.fetchFunction = (_url: string, init: { body: string }) => handle(init.body);
}

/** An empty in-process Postgres with no tables. */
export async function openTestDatabase() {
    const db = await PGlite.create();
    const handle = neonHandler(db);
    pointClientAt(handle);
    return { sql, handle, exec: (text: string) => db.exec(text) };
}

/** An in-process Postgres with every migration applied. */
export async function useTestDatabase() {
    const db = await openTestDatabase();
    await migrate(sql);
    return db;
}

export async function addHill(name: string, open = "09:00", close = "21:00") {
    const [row] = await sql`
        INSERT INTO hills (name, location, latitude, longitude, open_time, close_time)
        VALUES (${name}, 'Ontario', 44.5, -79.7, ${open}, ${close}) RETURNING id`;
    return Number(row.id);
}
