import { sql } from "@/db-connection/db";
import { memberRoute } from "@/db-connection/member-route";
import { ok } from "@/lib/replies";

export const dynamic = "force-dynamic";

/** The member's saved hills. */
export const GET = memberRoute(async (_req, member) =>
    ok(await sql`SELECT hill_id, alert_threshold FROM saved_hills WHERE member_id = ${member.id} ORDER BY created_at`));
