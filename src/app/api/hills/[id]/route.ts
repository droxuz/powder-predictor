import { sql } from "@/db-connection/db";
import { hillSummaries } from "@/db-connection/hill-summaries";
import type { HillDetail } from "@/lib/hills";
import { torontoDay } from "@/lib/toronto";

export const dynamic = "force-dynamic";

const fail = (message: string, status: number) => Response.json({ success: false, message }, { status });

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
    const hillId = Number((await context.params).id);
    if (!Number.isInteger(hillId)) return fail("Invalid hill ID", 400);

    try {
        const now = new Date();
        const [summary] = await hillSummaries(now, hillId);
        if (!summary) return fail("Hill not found", 404);

        const day = torontoDay(now);
        const hourly = await sql`
            SELECT date_part('hour', c.timestamp AT TIME ZONE 'America/Toronto')::int AS hour,
                   c.timestamp, s.powder_score, c.temperature_2m, c.wind_speed_10m, c.wind_gusts_10m,
                   c.snowfall, c.rain, round((c.snow_depth * 100)::numeric, 1)::float8 AS snow_depth
            FROM hill_conditions c
            LEFT JOIN powder_prediction_score s ON s.hill_id = c.hill_id AND s.timestamp = c.timestamp
            WHERE c.hill_id = ${hillId}
              AND c.timestamp >= (${day}::date)::timestamp AT TIME ZONE 'America/Toronto'
              AND c.timestamp < (${day}::date + 7)::timestamp AT TIME ZONE 'America/Toronto'
            ORDER BY c.timestamp`;

        const hill: HillDetail = { ...summary, hourly: hourly as HillDetail["hourly"] };
        return Response.json({ success: true, data: hill });
    } catch (error) {
        console.error("Failed to fetch hill detail:", error);
        return fail("Failed to fetch hill detail", 500);
    }
}
