import { sql } from "@/db-connection/db";

const WINDOW_MS = 60_000;
const MAX_WRITES = 30;

/**
 * Counts one write by a member. Returns the seconds to wait if they are over 30 a minute, else null.
 * One statement does the check and the count, so parallel requests cannot slip past it.
 */
export async function countWrite(memberId: string): Promise<number | null> {
    const key = `write:${memberId}`;
    const now = Date.now();
    const [row] = await sql`
        INSERT INTO "rateLimit" AS r ("id", "key", "count", "lastRequest") VALUES (${key}, ${key}, 1, ${now})
        ON CONFLICT ("key") DO UPDATE SET
            "count" = CASE WHEN r."lastRequest" <= ${now - WINDOW_MS} THEN 1 ELSE r."count" + 1 END,
            "lastRequest" = CASE WHEN r."lastRequest" <= ${now - WINDOW_MS} THEN ${now} ELSE r."lastRequest" END
        RETURNING "count", "lastRequest"`;
    if (row.count <= MAX_WRITES) return null;
    return Math.max(1, Math.ceil((Number(row.lastRequest) + WINDOW_MS - now) / 1000));
}
