import { sql } from "@/db-connection/db";
import { type LatestBases, baseDepthAt, trustedBase } from "@/lib/base-depth";
import { isCronRequest } from "@/lib/cron-auth";
import { type ModelState, type OpeningHours, dayScores, emptyHill, runHill } from "@/lib/hill-model";
import { MAX_PAST_DAYS, type Place, type WeatherHour, fetchForecast } from "@/lib/open-meteo";
import { torontoDay } from "@/lib/toronto";

export const dynamic = "force-dynamic";

const saveConditions = (hillId: number, hours: WeatherHour[]) => sql`
    INSERT INTO hill_conditions (hill_id, timestamp, temperature_2m, wind_speed_10m, wind_gusts_10m, rain, snowfall, snow_depth)
    SELECT ${hillId}, * FROM unnest(
        ${hours.map((h) => h.time)}::timestamptz[],
        ${hours.map((h) => h.temperature_2m)}::float8[],
        ${hours.map((h) => h.wind_speed_10m)}::float8[],
        ${hours.map((h) => h.wind_gusts_10m)}::float8[],
        ${hours.map((h) => h.rain)}::float8[],
        ${hours.map((h) => h.snowfall)}::float8[],
        ${hours.map((h) => h.snow_depth)}::float8[])
    ON CONFLICT (hill_id, timestamp) DO UPDATE SET
        temperature_2m = EXCLUDED.temperature_2m,
        wind_speed_10m = EXCLUDED.wind_speed_10m,
        wind_gusts_10m = EXCLUDED.wind_gusts_10m,
        rain = EXCLUDED.rain,
        snowfall = EXCLUDED.snowfall,
        snow_depth = EXCLUDED.snow_depth`;

const saveState = (hillId: number, asOf: string, state: ModelState) => sql`
    INSERT INTO hill_state (hill_id, as_of, state) VALUES (${hillId}, ${asOf}, ${JSON.stringify(state)})
    ON CONFLICT (hill_id) DO UPDATE SET as_of = EXCLUDED.as_of, state = EXCLUDED.state
    WHERE hill_state.as_of < EXCLUDED.as_of`;

/** Sets the score a finished day really had beside every forecast made for it. */
const logActual = (hillId: number, days: Map<string, number>) => sql`
    UPDATE forecast_scores f SET actual_score = d.score
    FROM unnest(${[...days.keys()]}::date[], ${[...days.values()]}::float8[]) AS d(day, score)
    WHERE f.hill_id = ${hillId} AND f.day = d.day`;

type Hill = Place & OpeningHours & LatestBases & { id: number; as_of: Date | null; state: ModelState | null };

const HOUR = 3_600_000;

/** Steps the hill's snow through every finished day it has not seen, then stores today and the forecast. */
async function syncHill(hill: Hill, now: Date) {
    const daysBehind = hill.as_of ? Math.ceil((now.getTime() - hill.as_of.getTime()) / (24 * HOUR)) : Infinity;
    const known = daysBehind <= MAX_PAST_DAYS;
    const hours = await fetchForecast(hill, known ? Math.max(1, daysBehind) : MAX_PAST_DAYS);

    const today = torontoDay(now);
    const start = hours.findIndex((h) => torontoDay(new Date(h.time)) === today);
    if (start < 1) throw new Error("Open-Meteo did not cover yesterday and today");

    const seenUntil = known ? hill.as_of!.getTime() : -Infinity;
    const past = hours.slice(0, start).filter((h) => Date.parse(h.time) > seenUntil);
    if (known && past.length > 0 && Date.parse(past[0].time) !== seenUntil + HOUR) {
        throw new Error("Open-Meteo left a gap after the hours already counted");
    }

    const writes = [saveConditions(hill.id, hours.slice(start))];
    if (past.length > 0) {
        const base = trustedBase(hill, now);
        const { state, scored } = runHill(known ? hill.state! : emptyHill(), past, hill, (time, modelCm) =>
            baseDepthAt(base, time, modelCm));
        writes.push(saveState(hill.id, past[past.length - 1].time, state), logActual(hill.id, dayScores(scored)));
    }
    await sql.transaction(writes);
}

export async function GET(req: Request) {
    if (!isCronRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const hills = await sql`
            SELECT h.id, h.latitude, h.longitude, h.open_time, h.close_time, s.as_of, s.state, b.*
            FROM hills h
            LEFT JOIN hill_state s ON s.hill_id = h.id
            JOIN latest_bases b ON b.hill_id = h.id
            ORDER BY h.id`;
        const now = new Date();
        const failed: number[] = [];
        for (const hill of hills) {
            try {
                await syncHill(hill as Hill, now);
            } catch (error) {
                console.error(`Weather sync failed for hill ${hill.id}:`, error);
                failed.push(hill.id);
            }
        }
        if (failed.length > 0) {
            return Response.json(
                { success: false, message: `Weather failed to sync for ${failed.length} of ${hills.length} hills`, failed },
                { status: 502 },
            );
        }
        return Response.json({ success: true, message: "Weather synced" });
    } catch (error) {
        console.error("Syncing weather failed:", error);
        return Response.json({ success: false, message: "Weather failed to sync" }, { status: 500 });
    }
}
