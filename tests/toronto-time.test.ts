import { readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as cleanUp } from "@/app/api/clean-up-weather/route";
import { GET as getHill } from "@/app/api/hills/[id]/route";
import { GET as listHills } from "@/app/api/hills/route";
import { GET as sync } from "@/app/api/sync-weather/route";
import { formatAxisTimestamp } from "@/components/HillForecastCharts";
import { migrate } from "../scripts/migrations";
import { addHill, openTestDatabase, pointClientAt, useTestDatabase } from "./helpers/db";
import { cron, hoursFrom, openMeteoBody } from "./helpers/weather";

let sql: Awaited<ReturnType<typeof useTestDatabase>>["sql"];
let sqlHandle: Awaited<ReturnType<typeof useTestDatabase>>["handle"];
beforeAll(async () => { ({ sql, handle: sqlHandle } = await useTestDatabase()); });

beforeEach(async () => {
    await sql`TRUNCATE hills CASCADE`;
    vi.stubEnv("SECRET_KEY_CRON", "test-token");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const detail = async (id: number) =>
    (await (await getHill(new Request("http://localhost"), { params: Promise.resolve({ id: String(id) }) })).json()).data;

describe.each([
    ["January", "2026-01-15T05:00:00Z", "2026-01-15T19:00:00.000Z"],
    ["July", "2026-07-15T04:00:00Z", "2026-07-15T18:00:00.000Z"],
])("Toronto hours in %s", (_month, midnight, twoPm) => {
    it("stores a 14:00 hour for a hill open 9:00 to 21:00 and returns it as 14:00", async () => {
        vi.setSystemTime(new Date(Date.parse(midnight) + 8 * 3_600_000)); // 8:00 in Toronto
        const id = await addHill("Test Hill", "09:00", "21:00");
        const dayBefore = new Date(Date.parse(midnight) - 86_400_000).toISOString();
        const hours = hoursFrom(dayBefore, 8 * 24, (h) => ({ temperature_2m: h === 24 + 14 ? -14 : -5, snow_depth: 0.35 }));
        vi.stubGlobal("fetch", async () => Response.json(openMeteoBody(hours)));

        expect((await sync(cron())).status).toBe(200);
        await sql`INSERT INTO powder_prediction_score (hill_id, timestamp, powder_score)
                  SELECT hill_id, timestamp, CASE WHEN temperature_2m = -14 THEN 90 ELSE 50 END FROM hill_conditions`;

        const hill = await detail(id);
        expect(hill.hourly).toHaveLength(7 * 24);
        const slot = hill.hourly[14];
        expect(slot).toMatchObject({ hour: 14, timestamp: twoPm, temperature_2m: -14, snow_depth: 35 });
        expect(formatAxisTimestamp(slot.timestamp)).toMatch(/2\s*p\.?m/i);

        const [listed] = (await (await listHills()).json()).data;
        expect(listed.best_window).toBe("13:00 – 15:00");
        expect(listed).toMatchObject({ open_time: "9:00", close_time: "21:00" });
    });
});

it("offers no window outside opening hours or already over", async () => {
    vi.setSystemTime(new Date("2026-01-16T01:30:00Z")); // 20:30 in Toronto
    const id = await addHill("Test Hill", "09:00", "21:00");
    await sql`INSERT INTO powder_prediction_score (hill_id, timestamp, powder_score)
              SELECT ${id}, t, 90 FROM generate_series('2026-01-15T05:00Z'::timestamptz, '2026-01-16T04:00Z', '1 hour') t`;
    expect((await (await listHills()).json()).data[0].best_window).toBeNull();
});

it("migrates old wall-clock rows as Toronto time and keeps them", async () => {
    const old = await openTestDatabase();
    await old.exec(readFileSync("src/sql-schema/schema.sql", "utf8"));
    await old.exec(`
        INSERT INTO hills (name, location, latitude, longitude, open_time, close_time) VALUES ('Old', 'ON', 44, -79, '9:00', '21:00');
        INSERT INTO hill_conditions (hill_id, timestamp) VALUES (1, '2026-01-15 14:00'), (1, '2026-07-15 14:00'), (1, '2026-03-08 02:00'), (1, '2026-03-08 03:00');
        INSERT INTO powder_prediction_score (hill_id, timestamp, powder_score) VALUES (1, '2026-01-15 14:00', 50);`);
    expect(await migrate(old.sql)).not.toContain("schema.sql");

    const rows = await old.sql`SELECT timestamp FROM hill_conditions ORDER BY timestamp`;
    expect(rows.map((r) => r.timestamp.toISOString())).toEqual([
        "2026-01-15T19:00:00.000Z", "2026-03-08T07:00:00.000Z", "2026-07-15T18:00:00.000Z",
    ]);
    expect(await old.sql`SELECT 1 FROM powder_prediction_score WHERE timestamp = '2026-01-15T19:00Z'`).toHaveLength(1);
    expect(await migrate(old.sql)).toEqual([]);
    pointClientAt(sqlHandle);
});

describe("sync failures", () => {
    it("fails the whole request but keeps the hills that worked", async () => {
        vi.setSystemTime(new Date("2026-01-15T13:00:00Z"));
        const good = await addHill("Good");
        const bad = await addHill("Bad");
        await sql`UPDATE hills SET latitude = 1 WHERE id = ${bad}`;
        const body = openMeteoBody(hoursFrom("2026-01-14T05:00:00Z", 192, () => ({})));
        vi.stubGlobal("fetch", async (url: string) =>
            url.includes("latitude=1&") ? new Response("upstream secret", { status: 500 }) : Response.json(body));

        const res = await sync(cron());
        expect(res.status).toBe(502);
        const text = await res.text();
        expect(JSON.parse(text)).toMatchObject({ success: false, failed: [bad] });
        expect(text).not.toContain("upstream");
        const saved = await sql`SELECT DISTINCT hill_id FROM hill_conditions`;
        expect(saved).toEqual([{ hill_id: good }]);
    });

    it("cleans up both tables or neither", async () => {
        const id = await addHill("Hill");
        await sql`INSERT INTO hill_conditions (hill_id, timestamp) VALUES (${id}, '2020-01-01T00:00Z')`;
        await sql`ALTER TABLE powder_prediction_score RENAME TO hidden`;
        try {
            expect((await cleanUp(cron())).status).toBe(500);
            expect(await sql`SELECT 1 FROM hill_conditions`).toHaveLength(1);
        } finally {
            await sql`ALTER TABLE hidden RENAME TO powder_prediction_score`;
        }
    });
});
