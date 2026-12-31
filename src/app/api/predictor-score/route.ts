import { sql } from "@/db-connection/db";
import { type LatestBases, baseDepthAt, trustedBase } from "@/lib/base-depth";
import { isCronRequest } from "@/lib/cron-auth";
import { type ModelState, type OpeningHours, type ScoredHour, dayScores, runHill } from "@/lib/hill-model";
import type { WeatherHour } from "@/lib/open-meteo";
import { torontoDay } from "@/lib/toronto";

export const dynamic = "force-dynamic";

const saveScores = (hillId: number, hours: ScoredHour[]) => sql`
    INSERT INTO powder_prediction_score (
        hill_id, timestamp, powder_score, base_cm, fresh_cm, part_base, part_lift, part_surface, part_powder, density)
    SELECT ${hillId}, * FROM unnest(
        ${hours.map((h) => h.time)}::timestamptz[],
        ${hours.map((h) => h.parts.score)}::float8[],
        ${hours.map((h) => h.baseCm)}::float8[],
        ${hours.map((h) => h.freshCm)}::float8[],
        ${hours.map((h) => h.parts.base)}::float8[],
        ${hours.map((h) => h.parts.lift)}::float8[],
        ${hours.map((h) => h.parts.surface)}::float8[],
        ${hours.map((h) => h.parts.powder)}::float8[],
        ${hours.map((h) => h.parts.density)}::float8[])
    ON CONFLICT (hill_id, timestamp) DO UPDATE SET
        powder_score = EXCLUDED.powder_score,
        base_cm = EXCLUDED.base_cm,
        fresh_cm = EXCLUDED.fresh_cm,
        part_base = EXCLUDED.part_base,
        part_lift = EXCLUDED.part_lift,
        part_surface = EXCLUDED.part_surface,
        part_powder = EXCLUDED.part_powder,
        density = EXCLUDED.density`;

/** Logs each day's score with how many days ahead it was forecast. A later run on the same day replaces it. */
const logForecast = (hillId: number, today: string, days: Map<string, number>) => sql`
    INSERT INTO forecast_scores (hill_id, day, lead_days, forecast_score)
    SELECT ${hillId}, d.day, d.day - ${today}::date, d.score
    FROM unnest(${[...days.keys()]}::date[], ${[...days.values()]}::float8[]) AS d(day, score)
    WHERE d.day - ${today}::date BETWEEN 0 AND 6
    ON CONFLICT (hill_id, day, lead_days) DO UPDATE SET forecast_score = EXCLUDED.forecast_score`;

type Hill = OpeningHours & LatestBases & { id: number; state: ModelState };

export async function GET(req: Request) {
    if (!isCronRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const now = new Date();
        // A hill with no state has never synced, so there is nothing to score yet.
        const [hills, conditions] = await sql.transaction([
            sql`SELECT h.id, h.open_time, h.close_time, s.state, b.*
                FROM hills h JOIN hill_state s ON s.hill_id = h.id JOIN latest_bases b ON b.hill_id = h.id`,
            sql`SELECT c.*, to_json(c.timestamp AT TIME ZONE 'UTC') #>> '{}' || 'Z' AS time
                FROM hill_conditions c JOIN hill_state s ON s.hill_id = c.hill_id
                WHERE c.timestamp > s.as_of
                ORDER BY c.timestamp`,
        ]);
        const hoursByHill = Map.groupBy(conditions, (c) => c.hill_id);

        const today = torontoDay(now);
        const writes = (hills as Hill[]).flatMap((hill) => {
            const hours = (hoursByHill.get(hill.id) ?? []) as WeatherHour[];
            const base = trustedBase(hill, now);
            const { scored } = runHill(hill.state, hours, hill, (time, modelCm) => baseDepthAt(base, time, modelCm));
            return scored.length > 0 ? [[saveScores(hill.id, scored), logForecast(hill.id, today, dayScores(scored))]] : [];
        });
        if (writes.length > 0) await sql.transaction(writes.flat());
        return Response.json({ success: true, message: `Scored ${writes.length} hills` });
    } catch (error) {
        console.error("Score calculation failed:", error);
        return Response.json({ success: false, message: "Score calculation failed" }, { status: 500 });
    }
}
