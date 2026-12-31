import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as accuracy } from "@/app/api/forecast-accuracy/route";
import { GET as getHill } from "@/app/api/hills/[id]/route";
import { GET as hillReports } from "@/app/api/hills/[id]/reports/route";
import { GET as listHills } from "@/app/api/hills/route";
import { GET as savedHills } from "@/app/api/me/hills/route";
import { PUT as saveHill } from "@/app/api/me/hills/[id]/route";
import { GET as whoAmI } from "@/app/api/session/route";
import { PASSWORD, auth, catchEmail, freshIp, newMember, request } from "./helpers/auth";
import { addHill, useTestDatabase } from "./helpers/db";

let sql: Awaited<ReturnType<typeof useTestDatabase>>["sql"];
let hill: number;

beforeAll(async () => {
    ({ sql } = await useTestDatabase());
    hill = await addHill("Hill");
});
beforeEach(() => {
    catchEmail();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-15T17:00:00Z") });
});
afterEach(() => { vi.useRealTimers(); });
afterAll(() => { vi.unstubAllGlobals(); });

const at = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });

/** Expects a 429 that names a wait of at most `window` seconds, and returns the wait. */
async function expectLimited(res: Response, window: number) {
    expect(res.status).toBe(429);
    const wait = Number(res.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(window);
    return wait;
}

describe.each([
    ["sign-in/email", 5, 60, { email: "a@example.com", password: PASSWORD }],
    ["sign-up/email", 3, 3600, { name: "someone", email: "a@example.com", password: PASSWORD }],
    ["request-password-reset", 3, 3600, { email: "a@example.com" }],
    ["reset-password", 3, 3600, { token: "nope", newPassword: PASSWORD }],
    ["send-verification-email", 3, 3600, { email: "a@example.com" }],
])("%s", (path, max, window, body) => {
    it(`allows ${max} in ${window} seconds per address, and the count survives a restart`, async () => {
        const ip = freshIp();
        for (let i = 0; i < max; i++) expect((await auth(path, body, { ip })).status).not.toBe(429);
        await expectLimited(await auth(path, body, { ip }), window);
        expect((await auth(path, body, { ip: freshIp() })).status).not.toBe(429);

        // A restarted server loads every app module again and has only the database to go on.
        vi.resetModules();
        const restarted = await import("@/app/api/auth/[...all]/route");
        const again = () => restarted.POST(request(`/api/auth/${path}`, body, { ip }));
        const wait = await expectLimited(await again(), window);

        vi.setSystemTime(Date.now() + (wait + 1) * 1000);
        expect((await again()).status).not.toBe(429);
    });
});

it("keeps the count nowhere but the database", async () => {
    const ip = freshIp();
    const login = () => auth("sign-in/email", { email: "a@example.com", password: PASSWORD }, { ip });
    for (let i = 0; i < 5; i++) await login();
    await expectLimited(await login(), 60);
    const removed = await sql`DELETE FROM "rateLimit" WHERE "key" LIKE ${`${ip}%`} RETURNING "count"`;
    expect(removed).toEqual([{ count: 5 }]);
    expect((await login()).status).not.toBe(429);
});

it("ignores an address the client claims in x-forwarded-for", async () => {
    const ip = freshIp();
    const login = (claimed: string) => {
        const req = request("/api/auth/sign-in/email", { email: "a@example.com", password: PASSWORD }, { ip });
        req.headers.set("x-forwarded-for", claimed);
        return import("@/app/api/auth/[...all]/route").then((r) => r.POST(req));
    };
    for (let i = 0; i < 5; i++) await login(`198.51.100.${i}`);
    await expectLimited(await login("198.51.100.99"), 60);
});

describe("member writes", () => {
    it("allows 30 a minute per member across a restart, and never limits reads", async () => {
        const [busy, calm] = [await newMember("busy"), await newMember("calm")];
        const put = (cookie: string) => request("/", { alert_threshold: 60 }, { cookie, method: "PUT" });
        // In parallel, so a check that reads and then writes would let some extra through.
        const statuses = await Promise.all(Array.from({ length: 33 }, async () => (await saveHill(put(busy), at(hill))).status));
        expect(statuses.filter((s) => s === 200)).toHaveLength(30);
        expect(statuses.filter((s) => s === 429)).toHaveLength(3);

        vi.resetModules();
        const restarted = await import("@/app/api/me/hills/[id]/route");
        const wait = await expectLimited(await restarted.PUT(put(busy), at(hill)), 60);
        expect((await saveHill(put(calm), at(hill))).status).toBe(200);
        expect((await savedHills(request("/", undefined, { cookie: busy, method: "GET" }), undefined)).status).toBe(200);

        vi.setSystemTime(Date.now() + wait * 1000);
        expect((await saveHill(put(busy), at(hill))).status).toBe(200);
    });
});

describe("caching", () => {
    const get = () => request("/", undefined, { method: "GET" });

    it.each([
        ["hills", () => listHills()],
        ["hill", () => getHill(get(), at(hill))],
        ["reports", () => hillReports(get(), at(hill))],
        ["forecast accuracy", () => accuracy()],
    ])("lets the CDN keep public %s for 10 minutes", async (_name, call) => {
        const res = await call();
        expect(res.status).toBe(200);
        expect(res.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=600");
        expect(res.headers.getSetCookie()).toEqual([]);
    });

    it("never lets it keep member replies or errors", async () => {
        const cookie = await newMember("private");
        const replies = [
            await whoAmI(request("/", undefined, { cookie, method: "GET" })),
            await savedHills(request("/", undefined, { cookie, method: "GET" }), undefined),
            await getHill(get(), at(999_999)),
        ];
        for (const res of replies) expect(res.headers.get("cache-control")).toBe("private, no-store");
    });
});
