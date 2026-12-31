import { sql } from "@/db-connection/db";
import { memberRoute } from "@/db-connection/member-route";
import { fail, ok } from "@/lib/replies";
import { torontoDay } from "@/lib/toronto";
import { isRatableDay, isRating } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** The member's own day ratings, newest first. */
export const GET = memberRoute(async (_req, member) =>
    ok(await sql`
        SELECT r.hill_id, h.name AS hill, r.day::text AS day, r.rating
        FROM day_ratings r JOIN hills h ON h.id = r.hill_id
        WHERE r.member_id = ${member.id}
        ORDER BY r.day DESC, h.name
        LIMIT 100`));

/** Rate one day at one hill, or change that rating. */
export const PUT = memberRoute(async (req, member) => {
    const { hill_id: hillId, day, rating } = (await req.json().catch(() => null)) ?? {};
    if (!Number.isInteger(hillId)) return fail("Pick a hill.", 400);
    if (!isRating(rating)) return fail("Ratings are 1 to 5.", 400);
    if (!isRatableDay(day, torontoDay())) return fail("Rate today or a day in the last 30 days.", 400);

    const [saved] = await sql`
        INSERT INTO day_ratings (member_id, hill_id, day, rating, day_score)
        SELECT ${member.id}, h.id, ${day}::date, ${rating}, (
            SELECT coalesce(f.actual_score, f.forecast_score) FROM forecast_scores f
            WHERE f.hill_id = h.id AND f.day = ${day}::date ORDER BY f.lead_days LIMIT 1)
        FROM hills h WHERE h.id = ${hillId}
        ON CONFLICT (member_id, hill_id, day) DO UPDATE SET rating = EXCLUDED.rating, day_score = EXCLUDED.day_score
        RETURNING hill_id, day::text AS day, rating`;
    return saved ? ok(saved) : fail("Hill not found", 404);
});
