import { sql } from "@/db-connection/db";
import { isCronRequest } from "@/lib/cron-auth";

const fail = (message: string, status: number) => Response.json({ success: false, message }, { status });

const isDepth = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 400;

/** Admin entry for a hill with no readable report page. Takes the same bearer token as the sync routes. */
export async function POST(req: Request) {
    if (!isCronRequest(req)) return fail("Unauthorized", 401);

    const body = await req.json().catch(() => null);
    const { hill_id: hillId, base_low_cm: low = null, base_high_cm: high = low, is_open: isOpen = null } = body ?? {};
    if (!Number.isInteger(hillId)) return fail("hill_id must be a hill's ID", 400);
    if (low === null ? high !== null : !isDepth(low) || !isDepth(high) || low > high) {
        return fail("Base must be 0 to 400 cm, low before high", 400);
    }
    if (isOpen !== null && typeof isOpen !== "boolean") return fail("is_open must be true or false", 400);
    if (low === null && isOpen === null) return fail("Give a base, an open status, or both", 400);

    try {
        const [row] = await sql`
            INSERT INTO base_reports (hill_id, base_low_cm, base_high_cm, is_open, observed_at)
            SELECT id, ${low}::float8, ${high}::float8, ${isOpen}::boolean, ${new Date().toISOString()}::timestamptz
            FROM hills WHERE id = ${hillId}
            RETURNING id`;
        return row ? Response.json({ success: true }, { status: 201 }) : fail("Hill not found", 404);
    } catch (error) {
        console.error("Saving a base entry failed:", error);
        return fail("Could not save the base", 500);
    }
}
