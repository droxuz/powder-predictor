import { sql } from "@/db-connection/db";
import { currentUser, fail } from "@/db-connection/auth";
import { CONDITIONS, isUserScore, type Condition } from "@/lib/validation";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function hillIdFrom(context: Context) {
    const id = Number((await context.params).id);
    return Number.isInteger(id) ? id : null;
}

/** Rider reports for this hill from the last 3 days, newest first. */
export async function GET(_req: Request, context: Context) {
    const hillId = await hillIdFrom(context);
    if (hillId === null) return fail("Invalid hill ID", 400);

    const reports = await sql`
        SELECT r.id, r.condition, r.user_score, r.created_at, u.username
        FROM condition_reports r JOIN users u ON u.id = r.user_id
        WHERE r.hill_id = ${hillId} AND r.created_at > now() - interval '3 days'
        ORDER BY r.created_at DESC
        LIMIT 20`;
    return Response.json({ success: true, data: reports });
}

/** Add a report. Logged-in users only, one per hill every 24 hours. */
export async function POST(req: Request, context: Context) {
    const hillId = await hillIdFrom(context);
    if (hillId === null) return fail("Invalid hill ID", 400);

    const user = await currentUser();
    if (!user) return fail("Log in to post a report.", 401);

    const body = await req.json().catch(() => ({}));
    const condition = body?.condition as Condition;
    if (!CONDITIONS.includes(condition)) return fail("Pick a snow condition.", 400);
    if (body?.user_score != null && !isUserScore(body.user_score)) return fail("Scores are 1 to 10.", 400);
    const userScore = body?.user_score ?? null;

    const [recent] = await sql`
        SELECT 1 FROM condition_reports
        WHERE hill_id = ${hillId} AND user_id = ${user.id} AND created_at > now() - interval '24 hours'`;
    if (recent) return fail("You reported this hill in the last 24 hours. Come back tomorrow.", 429);

    const [report] = await sql`
        INSERT INTO condition_reports (hill_id, user_id, condition, user_score)
        SELECT id, ${user.id}, ${condition}, ${userScore} FROM hills WHERE id = ${hillId}
        RETURNING id, condition, user_score, created_at`;
    if (!report) return fail("Hill not found", 404);

    return Response.json({ success: true, data: { ...report, username: user.username } }, { status: 201 });
}
