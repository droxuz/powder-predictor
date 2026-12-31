import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as accuracy } from "@/app/api/forecast-accuracy/route";
import { GET as listHills } from "@/app/api/hills/route";
import { GET as score } from "@/app/api/predictor-score/route";
import { GET as sync } from "@/app/api/sync-weather/route";
import { parseHourly } from "@/lib/open-meteo";
import { seasonDay, winterScores } from "@/lib/season";
import { addHill, useTestDatabase } from "./helpers/db";
import { type Change, cron, hoursFrom, openMeteoBody, serveWeather } from "./helpers/weather";

let sql: Awaited<ReturnType<typeof useTestDatabase>>["sql"];
beforeAll(async () => { ({ sql } = await useTestDatabase()); });

const NOW = new Date("2026-01-15T11:00:00Z"); // season 2025, day 75
const DAY = 86_400_000;

beforeEach(async () => {
    await sql`TRUNCATE hills CASCADE`;
    vi.stubEnv("SECRET_KEY_CRON", "test-token");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

async function refresh(weather: Change = () => ({ temperature_2m: -8 })) {
    serveWeather(weather);
    expect((await sync(cron())).status).toBe(200);
    expect((await score(cron())).status).toBe(200);
}
const today = async () => (await (await listHills()).json()).data[0];
const addSeason = (hill: number, season: number, value: number, from = 60, to = 90) => sql`
    INSERT INTO season_scores (hill_id, season, season_day, score)
    SELECT ${hill}, ${season}, d, ${value} FROM generate_series(${from}::int, ${to}::int) d
    ON CONFLICT (hill_id, season, season_day) DO UPDATE SET score = EXCLUDED.score`;

describe("season days", () => {
    it.each([
        ["2025-11-01", { season: 2025, day: 0 }],
        ["2026-01-15", { season: 2025, day: 75 }],
        ["2026-04-15", { season: 2025, day: 165 }],
        ["2024-04-15", null], // a leap winter reaches the limit one day sooner
        ["2026-04-16", null],
        ["2026-07-15", null],
        ["2026-10-31", null],
    ])("places %s", (date, expected) => expect(seasonDay(date)).toEqual(expected));
});

describe("better than N% of days", () => {
    it("never uses today's data, or any of this winter's, in its own percentile", async () => {
        const id = await addHill("Hill");
        await refresh();
        const { avg_powder_score } = await today();
        expect(avg_powder_score).toBeGreaterThan(40);

        // Three past winters scored lower and one scored higher.
        for (const season of [2021, 2022, 2023]) await addSeason(id, season, avg_powder_score - 10);
        await addSeason(id, 2024, avg_powder_score + 10);
        expect((await today()).better_than_percent).toBe(75);

        // Today's own row and the rest of this winter, at either extreme, must change nothing.
        for (const extreme of [0, avg_powder_score, 100]) {
            await addSeason(id, 2025, extreme);
            expect((await today()).better_than_percent).toBe(75);
        }
        // A forecast log for today is not a source either.
        expect(await sql`SELECT 1 FROM forecast_scores WHERE day = '2026-01-15'`).toHaveLength(1);
    });

    it("compares only days within a week of this date, at this hill", async () => {
        const id = await addHill("A Hill");
        const other = await addHill("Other");
        await refresh();
        for (const season of [2021, 2022, 2023, 2024]) {
            await addSeason(id, season, 100, 0, 67);
            await addSeason(id, season, 1, 68, 82);
            await addSeason(id, season, 100, 83, 165);
            await addSeason(other, season, 100);
        }
        expect((await today()).better_than_percent).toBe(100);
    });

    it("says nothing without enough history", async () => {
        const id = await addHill("Hill");
        await refresh();
        expect((await today()).better_than_percent).toBeNull();
        await addSeason(id, 2024, 10);
        expect((await today()).better_than_percent).toBeNull();
    });
});

it("scores each day of a past winter from archived hours", () => {
    const hours = parseHourly(openMeteoBody(hoursFrom("2023-10-01T04:00:00Z", 198 * 24, () => ({ temperature_2m: -8 }))));
    const scores = winterScores(hours, { open_time: "09:00", close_time: "21:00" }, 2023);
    expect(scores[0].day).toBe(0);
    expect(scores.map((s) => s.day)).toEqual(scores.map((_, i) => i));
    expect(scores.length).toBeGreaterThanOrEqual(165);
    expect(scores.at(-1)?.score).toBeCloseTo(50, 0); // full machine-made base, groomed, no new snow
});

it("reports forecast error by lead day once the real weather is in", async () => {
    await addHill("Hill");
    const calm: Change = () => ({ temperature_2m: -8 });
    await refresh(calm);
    expect((await (await accuracy()).json()).data).toEqual([]);
    const [{ forecast_score: forecast }] = await sql`SELECT forecast_score FROM forecast_scores WHERE day = '2026-01-16' AND lead_days = 1`;

    // The 16th turns out windy. Two days later the sync learns that.
    vi.setSystemTime(NOW.getTime() + 2 * DAY);
    await refresh((t) => ({ temperature_2m: -8, wind_gusts_10m: t >= "2026-01-16T05:00" && t < "2026-01-17T05:00" ? 70 : 15 }));

    const { data } = await (await accuracy()).json();
    expect(data.map((d: { lead_days: number }) => d.lead_days)).toEqual([0, 1]);
    expect(data[0]).toMatchObject({ days: 1 });
    expect(data[0].mean_error).toBeCloseTo(0, 6); // the 15th was calm, as forecast

    const [{ actual_score: actual }] = await sql`SELECT actual_score FROM forecast_scores WHERE day = '2026-01-16' AND lead_days = 1`;
    expect(actual).toBeLessThan(forecast - 10);
    expect(data[1].mean_error).toBeCloseTo(forecast - actual, 6);
    expect(data[1].bias).toBeCloseTo(forecast - actual, 6);
});
