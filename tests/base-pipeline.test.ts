import { readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as enterBase } from "@/app/api/base-reports/route";
import { GET as listHills } from "@/app/api/hills/route";
import { GET as score } from "@/app/api/predictor-score/route";
import { GET as syncBase } from "@/app/api/sync-base/route";
import { GET as sync } from "@/app/api/sync-weather/route";
import type { HillOverview } from "@/lib/hills";
import { addHill, useTestDatabase } from "./helpers/db";
import { cron, serveWeather } from "./helpers/weather";

let sql: Awaited<ReturnType<typeof useTestDatabase>>["sql"];
beforeAll(async () => { ({ sql } = await useTestDatabase()); });

const NOW = new Date("2026-01-15T11:00:00Z");
const DAY = 86_400_000;

beforeEach(async () => {
    await sql`TRUNCATE hills CASCADE`;
    vi.stubEnv("SECRET_KEY_CRON", "test-token");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const page = readFileSync("tests/fixtures/mount-st-louis-moonstone.html", "utf8");
const MSLM = "Mount St. Louis Moonstone";

function serveSite(html = page, robots = "User-agent: *\nDisallow:") {
    const calls = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) =>
        new Response(url.endsWith("/robots.txt") ? robots : html));
    vi.stubGlobal("fetch", calls);
    return calls;
}

/** Cold, dry weather: no natural snow, and enough cold for snowmaking to reach its 60 cm target. */
async function rescore() {
    serveWeather(() => ({ temperature_2m: -8, snow_depth: 3 }));
    expect((await sync(cron())).status).toBe(200);
    expect((await score(cron())).status).toBe(200);
}
const hills = async (): Promise<HillOverview[]> => (await (await listHills()).json()).data;
const report = (id: number, cm: number | null, daysAgo: number, open: boolean | null = true) => sql`
    INSERT INTO base_reports (hill_id, base_low_cm, base_high_cm, is_open, source_url, observed_at)
    VALUES (${id}, ${cm}, ${cm}, ${open}, 'https://example.com', ${new Date(NOW.getTime() - daysAgo * DAY).toISOString()})`;
const admin = (body: object) => enterBase(new Request("http://localhost", {
    method: "POST", body: JSON.stringify(body), headers: { authorization: "Bearer test-token" },
}));

describe("reading report pages", () => {
    it("stores the reading and shows it as reported", async () => {
        await addHill(MSLM);
        const calls = serveSite();
        expect((await syncBase(cron())).status).toBe(200);
        for (const [, init] of calls.mock.calls) expect(init?.headers).toEqual({ "User-Agent": "PowderPredictor/1.0" });

        await rescore();
        const [hill] = await hills();
        expect(hill.base).toEqual({ kind: "reported", low_cm: 30, high_cm: 55, date: NOW.toISOString() });
    });

    it("asks each site at most twice in a day", async () => {
        await addHill(MSLM);
        const calls = serveSite();
        for (let hour = 0; hour < 24; hour++) {
            vi.setSystemTime(NOW.getTime() + hour * 3_600_000);
            await syncBase(cron());
        }
        expect(calls.mock.calls.filter(([url]) => url.endsWith("/status/"))).toHaveLength(2);
    });

    it.each([
        ["robots.txt forbids it", page, "User-agent: *\nDisallow: /"],
        ["the layout changed", "<h1>New site</h1>", ""],
        ["the depth is impossible", page.replace("30-55cm", "3055cm"), ""],
    ])("stores nothing and fails when %s", async (_why, html, robots) => {
        await addHill(MSLM);
        serveSite(html, robots);
        const res = await syncBase(cron());
        expect(res.status).toBe(502);
        expect((await res.json()).failed).toEqual([MSLM]);
        expect(await sql`SELECT 1 FROM base_reports`).toEqual([]);
    });

    it("needs the cron token", async () => {
        const calls = serveSite();
        expect((await syncBase(new Request("http://localhost"))).status).toBe(401);
        expect((await enterBase(new Request("http://localhost", { method: "POST" }))).status).toBe(401);
        expect(calls).not.toHaveBeenCalled();
    });
});

describe("order of trust", () => {
    const baseNow = async (id: number) =>
        (await sql`SELECT base_cm FROM powder_prediction_score WHERE hill_id = ${id} AND timestamp = ${NOW.toISOString()}`)[0].base_cm;

    it("uses a fresh report, then the admin entry, then the model, and never Open-Meteo's depth", async () => {
        const id = await addHill("Hill");
        await rescore();
        expect(await baseNow(id)).toBeCloseTo(60, 6); // the 3 m of snow_depth is ignored
        expect((await hills())[0].base).toMatchObject({ kind: "estimated", low_cm: 60, date: NOW.toISOString() });

        expect((await admin({ hill_id: id, base_low_cm: 20 })).status).toBe(201);
        await rescore();
        expect(await baseNow(id)).toBeCloseTo(20, 6);

        await report(id, 100, 6);
        await rescore();
        expect(await baseNow(id)).toBeCloseTo(20, 6); // six days old is too old

        await report(id, 100, 4.9);
        await rescore();
        const blended = await baseNow(id);
        expect(blended).toBeCloseTo(60 + 40 * Math.exp(-4.9 / 5), 6);
        expect((await hills())[0].base).toMatchObject({ kind: "reported", low_cm: 100 });
    });

    it("lets a report fade into the model across the forecast", async () => {
        const id = await addHill("Hill");
        await report(id, 20, 0);
        await rescore();
        const rows = await sql`SELECT base_cm FROM powder_prediction_score WHERE hill_id = ${id} AND timestamp >= ${NOW.toISOString()} ORDER BY timestamp`;
        const bases = rows.map((r) => r.base_cm);
        expect(bases[0]).toBeCloseTo(20, 6);
        expect(bases.every((b, i) => i === 0 || b > bases[i - 1])).toBe(true);
        expect(bases.at(-1)).toBeGreaterThan(45);
    });

    it.each([
        { base_low_cm: 401 }, { base_low_cm: -1 }, { base_low_cm: 50, base_high_cm: 40 }, { base_low_cm: "40" }, {},
        { base_high_cm: 40 }, { is_open: "yes" },
    ])("rejects the admin entry %j", async (entry) => {
        const id = await addHill("Hill");
        expect((await admin({ hill_id: id, ...entry })).status).toBe(400);
    });
});

it("ranks closed hills last, with no best window", async () => {
    const closed = await addHill("A Closed Hill");
    const poor = await addHill("B Poor Hill");
    const stale = await addHill("C Reopened Hill");
    await report(closed, 200, 0, false);
    await report(poor, 18, 0, true);
    await report(stale, null, 6, false); // too old to count as closed now
    await rescore();

    const list = await hills();
    expect(list.map((h) => h.name)).toEqual(["C Reopened Hill", "B Poor Hill", "A Closed Hill"]);
    expect(list.map((h) => h.closed)).toEqual([false, false, true]);
    expect(list[2].max_powder_score).toBeGreaterThan(list[1].max_powder_score!);
    expect(list[2].best_window).toBeNull();
});
