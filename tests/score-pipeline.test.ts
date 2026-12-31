import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { GET as cleanUp } from "@/app/api/clean-up-weather/route";
import { GET as getHill } from "@/app/api/hills/[id]/route";
import { GET as listHills } from "@/app/api/hills/route";
import { GET as score } from "@/app/api/predictor-score/route";
import { GET as sync } from "@/app/api/sync-weather/route";
import { addHill, useTestDatabase } from "./helpers/db";
import { cron, serveWeather, type Change } from "./helpers/weather";

let sql: Awaited<ReturnType<typeof useTestDatabase>>["sql"];
beforeAll(async () => { ({ sql } = await useTestDatabase()); });

beforeEach(async () => {
    await sql`TRUNCATE hills CASCADE`;
    vi.stubEnv("SECRET_KEY_CRON", "test-token");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MORNING);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

const MORNING = new Date("2026-01-15T11:00:00Z"); // 6:00 in Toronto
const DAY = 86_400_000;

async function refresh(weather: Change) {
    serveWeather(weather);
    for (const step of [sync, score, cleanUp]) expect((await step(cron())).status).toBe(200);
}
const today = async () => (await (await listHills()).json()).data[0];
const stateOf = async (id: number) => (await sql`SELECT as_of, state FROM hill_state WHERE hill_id = ${id}`)[0];

const between = (time: string, from: string, to: string) => time >= from && time < to;

it("turns an overnight storm into a powder day, from sync to score to API", async () => {
    const id = await addHill("Storm Hill");
    await refresh((t) => ({
        temperature_2m: -9,
        snowfall: between(t, "2026-01-14T22:00", "2026-01-15T14:00") ? 1.5 : 0,
    }));

    const hill = await today();
    expect(hill.max_powder_score).toBeGreaterThanOrEqual(80);
    expect(hill.why_bullets[0]).toMatch(/^\d+ cm of untracked snow, light and dry$/);
    expect(hill.best_window).toBe("9:00 – 11:00");

    const res = await getHill(new Request("http://localhost"), { params: Promise.resolve({ id: String(id) }) });
    const { hourly, max_powder_score, avg_powder_score } = (await res.json()).data;
    expect(hourly).toHaveLength(7 * 24);
    const open = hourly.slice(9, 21).map((h: { powder_score: number }) => h.powder_score);
    expect(max_powder_score).toBeCloseTo(Math.max(...open), 6);
    expect(avg_powder_score).toBeCloseTo(open.reduce((a: number, x: number) => a + x, 0) / 12, 6);
    expect(open[0]).toBeGreaterThan(open[11]); // skiers use the fresh snow up
});

it("remembers yesterday's rain as today's ice", async () => {
    await addHill("Icy Hill");
    await refresh((t) => (between(t, "2026-01-14T12:00", "2026-01-14T18:00") ? { temperature_2m: 3, rain: 2 } : { temperature_2m: -8 }));
    const hill = await today();
    expect(hill.max_powder_score).toBeLessThan(40);
    expect(hill.why_bullets).toContain("Melted snow has frozen into ice");
});

it("scores a bare hill 0 and says why", async () => {
    await addHill("Bare Hill");
    await refresh(() => ({ temperature_2m: 8 }));
    const hill = await today();
    expect(hill).toMatchObject({ max_powder_score: 0, best_window: null });
    expect(hill.why_bullets).toEqual(["Not skiable: about 0 cm of base, and it takes 15 cm to start"]);
});

it("counts each past day once, however often the sync runs", async () => {
    const id = await addHill("Steady Hill");
    const weather: Change = (t) => ({ temperature_2m: -6, snowfall: t > "2025-11-01" && Number(t.slice(8, 10)) % 4 === 0 ? 0.3 : 0 });
    await refresh(weather);
    const first = await stateOf(id);
    expect(first.as_of.toISOString()).toBe("2026-01-15T04:00:00.000Z"); // 23:00 yesterday in Toronto
    await refresh(weather);
    expect(await stateOf(id)).toEqual(first);

    // Three days later it asks only for the missing days and lands where one long run would.
    vi.setSystemTime(MORNING.getTime() + 3 * DAY);
    await refresh(weather);
    const stepped = await stateOf(id);
    expect(stepped.as_of.toISOString()).toBe("2026-01-18T04:00:00.000Z");
    expect(vi.mocked(fetch).mock.calls.at(-1)?.[0]).toMatch(/past_days=4&/);

    await sql`DELETE FROM hill_state`;
    await refresh(weather);
    const fresh = (await stateOf(id)).state;
    expect(Object.keys(fresh)).toContain("natDepth");
    for (const key of Object.keys(fresh)) expect(stepped.state[key], key).toBeCloseTo(fresh[key], 6);
});

it("keeps weather the state has not counted when a sync is missed", async () => {
    await addHill("Missed Hill");
    await refresh(() => ({}));
    vi.setSystemTime(MORNING.getTime() + 2 * DAY);
    expect((await cleanUp(cron())).status).toBe(200);
    const [{ first }] = await sql`SELECT min(timestamp) AS first FROM hill_conditions`;
    expect(first.toISOString()).toBe("2026-01-15T05:00:00.000Z");
});
