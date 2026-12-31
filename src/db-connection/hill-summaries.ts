import { sql } from "@/db-connection/db";
import { type LatestBases, isClosed, shownBase, trustedBase } from "@/lib/base-depth";
import { type HillOverview, liftRisk } from "@/lib/hills";
import { seasonDay } from "@/lib/season";
import { torontoDay } from "@/lib/toronto";
import { whyBullets } from "@/lib/why-bullets";

const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));

/** "09:00:00" as "9:00". */
const formatTime = (time: unknown) => (time ? String(time).slice(0, 5).replace(/^0/, "") : null);

/** Fewer past days than this make a percentile meaningless. */
const MIN_PAST_DAYS = 45;

/** Today's summary for every hill, or for one. Open hills come first, then the best score. "Today" is the Ontario day containing `now`. */
export async function hillSummaries(now: Date, hillId: number | null = null): Promise<HillOverview[]> {
    const day = torontoDay(now);
    const at = seasonDay(day);
    const rows = await sql`
        WITH today AS (
            SELECT (${day}::date)::timestamp AT TIME ZONE 'America/Toronto' AS starts,
                   (${day}::date + 1)::timestamp AT TIME ZONE 'America/Toronto' AS ends
        )
        SELECT h.id, h.name, h.location, h.latitude, h.longitude, h.description, h.open_time, h.close_time,
               w.*, s.*, p.*, n.base_now, b.best_hour, y.*, lb.*
        FROM hills h
        CROSS JOIN today
        JOIN latest_bases lb ON lb.hill_id = h.id
        LEFT JOIN LATERAL (
            SELECT SUM(snowfall) AS daily_snowfall, SUM(rain) AS daily_rain,
                   MIN(temperature_2m) AS min_temp, MAX(temperature_2m) AS max_temp,
                   MAX(wind_speed_10m) AS max_wind
            FROM hill_conditions
            WHERE hill_id = h.id AND timestamp >= today.starts AND timestamp < today.ends
        ) w ON true
        LEFT JOIN LATERAL (
            -- Opening hours only: nobody skis the 3 am score.
            SELECT MAX(powder_score) AS max_powder_score, AVG(powder_score) AS avg_powder_score
            FROM powder_prediction_score
            WHERE hill_id = h.id AND timestamp >= today.starts AND timestamp < today.ends
              AND (timestamp AT TIME ZONE 'America/Toronto')::time >= h.open_time
              AND (timestamp AT TIME ZONE 'America/Toronto')::time < h.close_time
        ) s ON true
        LEFT JOIN LATERAL (
            SELECT p.base_cm, p.fresh_cm, p.part_base, p.part_lift, p.part_surface, p.part_powder, p.density,
                   c.temperature_2m AS peak_temp, c.rain AS peak_rain
            FROM powder_prediction_score p
            JOIN hill_conditions c ON c.hill_id = p.hill_id AND c.timestamp = p.timestamp
            WHERE p.hill_id = h.id AND p.timestamp >= today.starts AND p.timestamp < today.ends
              AND (p.timestamp AT TIME ZONE 'America/Toronto')::time >= h.open_time
              AND (p.timestamp AT TIME ZONE 'America/Toronto')::time < h.close_time
              AND p.part_base IS NOT NULL
            ORDER BY p.powder_score DESC, p.timestamp
            LIMIT 1
        ) p ON true
        LEFT JOIN LATERAL (
            SELECT base_cm AS base_now FROM powder_prediction_score
            WHERE hill_id = h.id AND timestamp = date_trunc('hour', ${now.toISOString()}::timestamptz)
        ) n ON true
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
        LEFT JOIN LATERAL (
            -- Earlier winters only, so today never counts towards its own rank.
            SELECT count(*)::int AS past_days, count(*) FILTER (WHERE score < s.avg_powder_score)::int AS past_worse
            FROM season_scores
            WHERE hill_id = h.id AND season < ${at?.season ?? null}::int
              AND season_day BETWEEN ${at?.day ?? null}::int - 7 AND ${at?.day ?? null}::int + 7
        ) y ON true
        WHERE ${hillId}::int IS NULL OR h.id = ${hillId}::int
        ORDER BY s.max_powder_score DESC NULLS LAST, h.name`;

    const hills = rows.map((row) => {
        const bases = row as LatestBases;
        const closed = isClosed(bases, now);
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
            closed,
            base: shownBase(trustedBase(bases, now), row.base_now ?? row.base_cm, now),
            better_than_percent:
                hill.avg_powder_score === null || row.past_days < MIN_PAST_DAYS
                    ? null
                    : Math.round((100 * row.past_worse) / row.past_days),
            best_window: closed || row.best_hour === null ? null : `${row.best_hour}:00 – ${row.best_hour + 2}:00`,
            why_bullets: row.part_base === null ? null : whyBullets({
                base: row.part_base,
                lift: row.part_lift,
                surface: row.part_surface,
                powder: row.part_powder,
                density: row.density,
                baseCm: row.base_cm,
                freshCm: row.fresh_cm,
                temp: row.peak_temp ?? 0,
                rainMm: row.peak_rain ?? 0,
            }),
        };
    });
    // The query already ordered by score, and this sort keeps that order within each group.
    return hills.sort((a, b) => Number(a.closed) - Number(b.closed));
}
