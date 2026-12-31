// Scores the last 10 finished winters for every hill from the Open-Meteo archive.
// Run: MIGRATE_DATABASE_URL=<database> node scripts/season-model.ts
// Winters already stored are skipped, so it can be stopped and run again. A full run takes about 6 minutes.
import { setTimeout as sleep } from "node:timers/promises";
import { neon, neonConfig } from "@neondatabase/serverless";
import { type Place, fetchArchive } from "../src/lib/open-meteo.ts";
import type { OpeningHours } from "../src/lib/hill-model.ts";
import { winterDates, winterScores } from "../src/lib/season.ts";
import { torontoDay } from "../src/lib/toronto.ts";

const WINTERS = 10;
const PAUSE_MS = 1_500; // Each request counts as about 14 of the 600 calls a minute Open-Meteo allows.

const url = process.env.MIGRATE_DATABASE_URL;
if (!url) throw new Error("Set MIGRATE_DATABASE_URL to the database to fill.");
if (process.env.NEON_LOCAL_PROXY) neonConfig.fetchEndpoint = process.env.NEON_LOCAL_PROXY;
const sql = neon(url);

const [year, month] = torontoDay().split("-").map(Number);
const lastFinished = month >= 5 ? year - 1 : year - 2;
const seasons = Array.from({ length: WINTERS }, (_, i) => lastFinished - i);

const hills = (await sql`SELECT id, name, latitude, longitude, open_time, close_time FROM hills ORDER BY id`) as
    (Place & OpeningHours & { id: number; name: string })[];
const stored = new Set((await sql`SELECT DISTINCT hill_id, season FROM season_scores`).map((r) => `${r.hill_id}/${r.season}`));

for (const hill of hills) {
    let added = 0;
    for (const season of seasons) {
        if (stored.has(`${hill.id}/${season}`)) continue;
        const { start, end } = winterDates(season);
        const scores = winterScores(await fetchArchive(hill, start, end), hill, season);
        await sql`
            INSERT INTO season_scores (hill_id, season, season_day, score)
            SELECT ${hill.id}, ${season}, * FROM unnest(${scores.map((s) => s.day)}::int[], ${scores.map((s) => s.score)}::float8[])
            ON CONFLICT (hill_id, season, season_day) DO UPDATE SET score = EXCLUDED.score`;
        added++;
        await sleep(PAUSE_MS);
    }
    console.log(`${hill.name}: added ${added} winters`);
}
