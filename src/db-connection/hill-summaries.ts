import { sql } from "@/db-connection/db";
import { type HillOverview, liftRisk } from "@/lib/hills";
import { torontoDay } from "@/lib/toronto";

const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));

/** "09:00:00" as "9:00". */
const formatTime = (time: unknown) => (time ? String(time).slice(0, 5).replace(/^0/, "") : null);

function whyBullets(hill: Pick<HillOverview, "avg_powder_score" | "daily_snowfall" | "daily_rain" | "max_temp" | "max_wind">) {
    const rain = hill.daily_rain ?? 0;
    const maxTemp = hill.max_temp ?? 0;
    const wind = hill.max_wind ?? 0;

    // If unskiable, lead with that and skip misleading weather detail
    if ((hill.avg_powder_score ?? 0) === 0) {
        const reasons = ["Not skiable — insufficient snow base"];
        if (rain > 0) reasons.push(`${rain.toFixed(1)} mm of rain detected`);
        if (maxTemp > 5) reasons.push(`Warm temps up to ${maxTemp.toFixed(1)} °C — snow melting`);
        return reasons;
    }

    const reasons = [
        (hill.daily_snowfall ?? 0) > 0 ? `${hill.daily_snowfall!.toFixed(1)} cm of fresh snowfall today` : "No new snowfall today",
    ];
    if (maxTemp < -3) reasons.push("Temps staying below −3 °C — low melt risk");
    else if (maxTemp >= 0) reasons.push("Temps near or above 0 °C — watch for soft snow");
    reasons.push(rain === 0 ? "No rain detected" : `${rain.toFixed(1)} mm of rain — possible icy patches`);
    if (wind >= 65) reasons.push(`Strong gusts up to ${wind} km/h — lift closures possible`);
    else if (wind >= 40) reasons.push(`Moderate wind up to ${wind} km/h`);
    return reasons.slice(0, 3);
}

/** Today's summary for every hill, or for one, best score first. "Today" is the Ontario day containing `now`. */
export async function hillSummaries(now: Date, hillId: number | null = null): Promise<HillOverview[]> {
    const day = torontoDay(now);
    const rows = await sql`
        WITH today AS (
            SELECT (${day}::date)::timestamp AT TIME ZONE 'America/Toronto' AS starts,
                   (${day}::date + 1)::timestamp AT TIME ZONE 'America/Toronto' AS ends
        )
        SELECT h.id, h.name, h.location, h.latitude, h.longitude, h.description, h.open_time, h.close_time,
               w.*, s.*, b.best_hour
        FROM hills h
        CROSS JOIN today
        LEFT JOIN LATERAL (
            SELECT SUM(snowfall) AS daily_snowfall, SUM(rain) AS daily_rain,
                   MIN(temperature_2m) AS min_temp, MAX(temperature_2m) AS max_temp,
                   MAX(wind_speed_10m) AS max_wind
            FROM hill_conditions
            WHERE hill_id = h.id AND timestamp >= today.starts AND timestamp < today.ends
        ) w ON true
        LEFT JOIN LATERAL (
            SELECT MAX(powder_score) AS max_powder_score, AVG(powder_score) AS avg_powder_score
            FROM powder_prediction_score
            WHERE hill_id = h.id AND timestamp >= today.starts AND timestamp < today.ends
        ) s ON true
        LEFT JOIN LATERAL (
            -- The best two hours in a row that are not over, fit inside opening hours and average 40 or more.
            SELECT date_part('hour', a.timestamp AT TIME ZONE 'America/Toronto')::int AS best_hour
            FROM powder_prediction_score a
            JOIN powder_prediction_score b
                ON b.hill_id = a.hill_id AND b.timestamp = a.timestamp + interval '1 hour'
            WHERE a.hill_id = h.id
              AND a.timestamp >= date_trunc('hour', ${now.toISOString()}::timestamptz)
              AND a.timestamp >= today.starts AND a.timestamp < today.ends
              AND (a.timestamp AT TIME ZONE 'America/Toronto')::time
                  BETWEEN h.open_time AND h.close_time - interval '2 hours'
              AND a.powder_score + b.powder_score >= 80
            ORDER BY a.powder_score + b.powder_score DESC, a.timestamp
            LIMIT 1
        ) b ON true
        WHERE ${hillId}::int IS NULL OR h.id = ${hillId}::int
        ORDER BY s.max_powder_score DESC NULLS LAST, h.name`;

    return rows.map((row) => {
        const hill = {
            id: Number(row.id),
            name: row.name,
            location: row.location,
            latitude: Number(row.latitude),
            longitude: Number(row.longitude),
            description: row.description,
            open_time: formatTime(row.open_time),
            close_time: formatTime(row.close_time),
            daily_snowfall: num(row.daily_snowfall),
            daily_rain: num(row.daily_rain),
            min_temp: num(row.min_temp),
            max_temp: num(row.max_temp),
            max_wind: num(row.max_wind),
            max_powder_score: num(row.max_powder_score),
            avg_powder_score: num(row.avg_powder_score),
        };
        return {
            ...hill,
            lift_risk: liftRisk(hill.max_wind),
            best_window: row.best_hour === null ? null : `${row.best_hour}:00 – ${row.best_hour + 2}:00`,
            why_bullets: whyBullets(hill),
        };
    });
}
