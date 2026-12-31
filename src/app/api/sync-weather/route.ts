import { sql } from "@/db-connection/db";
import { isCronRequest } from "@/lib/cron-auth";
import { type WeatherHour, fetchForecast } from "@/lib/open-meteo";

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

export async function GET(req: Request) {
    if (!isCronRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const hills = await sql`SELECT id, latitude, longitude FROM hills ORDER BY id`;
        const failed: number[] = [];
        for (const hill of hills) {
            try {
                await saveConditions(hill.id, await fetchForecast({ latitude: hill.latitude, longitude: hill.longitude }));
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
