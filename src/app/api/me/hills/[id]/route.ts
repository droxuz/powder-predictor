import { sql } from "@/db-connection/db";
import { type IdContext, hillIdFrom, memberRoute } from "@/db-connection/member-route";
import { fail, ok } from "@/lib/replies";
import { isThreshold } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Save a hill, or change its alert threshold. A null threshold turns the alert off. */
export const PUT = memberRoute<IdContext>(async (req, member, context) => {
    const hillId = await hillIdFrom(context);
    if (hillId === null) return fail("Invalid hill ID", 400);
    const threshold = (await req.json().catch(() => null))?.alert_threshold ?? null;
    if (threshold !== null && !isThreshold(threshold)) return fail("Alerts go from 1 to 100.", 400);

    const [saved] = await sql`
        INSERT INTO saved_hills (member_id, hill_id, alert_threshold)
        SELECT ${member.id}, id, ${threshold}::smallint FROM hills WHERE id = ${hillId}
        ON CONFLICT (member_id, hill_id) DO UPDATE SET alert_threshold = EXCLUDED.alert_threshold
        RETURNING hill_id, alert_threshold`;
    return saved ? ok(saved) : fail("Hill not found", 404);
});

/** Remove a saved hill. */
export const DELETE = memberRoute<IdContext>(async (_req, member, context) => {
    const hillId = await hillIdFrom(context);
    if (hillId === null) return fail("Invalid hill ID", 400);
    await sql`DELETE FROM saved_hills WHERE member_id = ${member.id} AND hill_id = ${hillId}`;
    return ok(null);
});
