import { sql } from "@/db-connection/db";
import { type IdContext, hillIdFrom, memberRoute } from "@/db-connection/member-route";
import { fail, ok, okPublic } from "@/lib/replies";
import { CONDITIONS, isUserScore } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Rider reports for this hill from the last 3 days, newest first. */
export async function GET(_req: Request, context: IdContext) {
    const hillId = await hillIdFrom(context);
    if (hillId === null) return fail("Invalid hill ID", 400);

    try {
        return okPublic(await sql`
            SELECT r.id, r.condition, r.user_score, r.created_at, coalesce(m.name, r.author) AS username
            FROM condition_reports r LEFT JOIN "user" m ON m.id = r.member_id
            WHERE r.hill_id = ${hillId} AND r.created_at > now() - interval '3 days'
            ORDER BY r.created_at DESC
            LIMIT 20`);
    } catch (error) {
        console.error("Failed to fetch reports:", error);
        return fail("Failed to fetch reports", 500);
    }
}

/** Add a report. Members only, one per hill every 24 hours. */
export const POST = memberRoute<IdContext>(async (req, member, context) => {
    const hillId = await hillIdFrom(context);
    if (hillId === null) return fail("Invalid hill ID", 400);

    const { condition, user_score: userScore = null } = (await req.json().catch(() => null)) ?? {};
    if (!CONDITIONS.includes(condition)) return fail("Pick a snow condition.", 400);
    if (userScore !== null && !isUserScore(userScore)) return fail("Scores are 1 to 10.", 400);

    const [recent] = await sql`
        SELECT 1 FROM condition_reports
        WHERE hill_id = ${hillId} AND member_id = ${member.id} AND created_at > now() - interval '24 hours'`;
    if (recent) return fail("You reported this hill in the last 24 hours. Come back tomorrow.", 429);

    const [report] = await sql`
        INSERT INTO condition_reports (hill_id, member_id, condition, user_score)
        SELECT id, ${member.id}, ${condition}, ${userScore}::smallint FROM hills WHERE id = ${hillId}
        RETURNING id, condition, user_score, created_at`;
    return report ? ok({ ...report, username: member.name }, 201) : fail("Hill not found", 404);
});
