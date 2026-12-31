import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as hillReports, POST as postReport } from "@/app/api/hills/[id]/reports/route";
import { GET as savedHills } from "@/app/api/me/hills/route";
import { DELETE as removeHill, PUT as saveHill } from "@/app/api/me/hills/[id]/route";
import { GET as ratings, PUT as rateDay } from "@/app/api/me/ratings/route";
import { GET as whoAmI } from "@/app/api/session/route";
import { torontoDay } from "@/lib/toronto";
import { migrate } from "../scripts/migrations";
import { PASSWORD, auth, catchEmail, cookieFrom, emailTo, inbox, newMember, request, signUp } from "./helpers/auth";
import { addHill, openTestDatabase, pointClientAt, useTestDatabase } from "./helpers/db";

let sql: Awaited<ReturnType<typeof useTestDatabase>>["sql"];
let handle: Awaited<ReturnType<typeof useTestDatabase>>["handle"];
let hill: number;

beforeAll(async () => {
    ({ sql, handle } = await useTestDatabase());
    hill = await addHill("Hill");
});
beforeEach(catchEmail);
afterAll(() => { vi.unstubAllGlobals(); });

const at = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
const me = async (cookie?: string) => (await (await whoAmI(request("/api/session", undefined, { cookie, method: "GET" }))).json()).data;
const data = async (res: Response) => (await res.json()).data;
const login = (email: string, password = PASSWORD) => auth("sign-in/email", { email, password });

describe("sign up and sign in", () => {
    it("refuses to sign in until the email is confirmed", async () => {
        const res = await signUp("newbie");
        expect(res.status).toBe(200);
        expect(cookieFrom(res)).toBe("");

        const refused = await login("newbie@example.com");
        expect(refused.status).toBe(403);
        expect((await refused.json()).code).toBe("EMAIL_NOT_VERIFIED");
        expect(refused.headers.getSetCookie()).toEqual([]);
        expect(await sql`SELECT 1 FROM "session" s JOIN "user" u ON u.id = s."userId" WHERE u.name = 'newbie'`).toEqual([]);
    });

    it("signs in after the emailed link is followed", async () => {
        const cookie = await newMember("ada");
        expect(await me(cookie)).toMatchObject({ name: "ada", email: "ada@example.com" });
        expect((await login("ada@example.com")).status).toBe(200);
        expect((await login("ada@example.com", "wrong password!")).status).toBe(401);
    });

    it("keeps the session in an httpOnly, Secure, SameSite=Lax cookie", async () => {
        await newMember("cookie_fan");
        const cookies = (await login("cookie_fan@example.com")).headers.getSetCookie();
        expect(cookies.some((c) => c.includes("session_token"))).toBe(true);
        for (const c of cookies) {
            expect(c).toMatch(/;\s*HttpOnly/i);
            expect(c).toMatch(/;\s*Secure/i);
            expect(c).toMatch(/;\s*SameSite=Lax/i);
            expect(c).toMatch(/^__Secure-/);
        }
    });

    it("keeps nothing in browser storage", () => {
        const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));
        expect(files.length).toBeGreaterThan(20);
        for (const f of files) expect(readFileSync(`src/${f}`, "utf8"), f).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    });

    it.each(["Has Space", "ab", "me@example.com", "<b>hi</b>"])("rejects the username %j", async (name) => {
        const res = await auth("sign-up/email", { name, email: "x@example.com", password: PASSWORD });
        expect(res.status).toBe(400);
        expect((await res.json()).message).toMatch(/^Usernames are/);
    });

    it.each(["short", "correct horse battery", "nouppercase7!", "Fresh-Snow7-Too-Long"])("rejects the password %j", async (password) => {
        const res = await auth("sign-up/email", { name: "weak", email: "weak@example.com", password });
        expect(res.status).toBe(400);
        expect((await res.json()).message).toMatch(/^Passwords must be/);
    });

    it("stores no readable password", async () => {
        const rows = await sql`SELECT password FROM "account"`;
        expect(rows.length).toBeGreaterThan(0);
        for (const { password } of rows) expect(password).not.toContain(PASSWORD);
    });
});

describe("replies that do not show who has an account", () => {
    beforeAll(async () => {
        catchEmail();
        await newMember("known");
        await signUp("pending");
    });

    // IDs and times differ on every call, so compare everything else.
    const shape = async (res: Response) => ({
        status: res.status,
        cookies: res.headers.getSetCookie(),
        body: JSON.parse(await res.text(), (key, value) =>
            ["id", "createdAt", "updatedAt"].includes(key) ? typeof value : key === "email" ? "email" : value),
    });

    it.each([
        ["password reset", "request-password-reset", {}],
        ["resent confirmation", "send-verification-email", {}],
        ["sign in with a wrong password", "sign-in/email", { password: "wrong password!" }],
        ["sign up", "sign-up/email", { name: "somebody", password: PASSWORD }],
    ])("%s", async (_what, path, extra) => {
        const replies = [];
        for (const name of ["known", "pending", `nobody_${path.length}`]) {
            replies.push(await shape(await auth(path, { email: `${name}@example.com`, ...extra })));
        }
        expect(replies[1]).toEqual(replies[0]);
        expect(replies[2]).toEqual(replies[0]);
    });

    it("tells the owner by email instead", async () => {
        await auth("sign-up/email", { name: "impostor", email: "known@example.com", password: PASSWORD });
        expect(await emailTo("known@example.com", /already have/)).toContain("/account");
        await auth("request-password-reset", { email: "stranger@example.com" });
        expect(inbox.filter((e) => e.to[0] === "stranger@example.com")).toEqual([]);
    });
});

describe("account control", () => {
    it("resets a password once per link and signs out every session", async () => {
        const cookie = await newMember("forgetful");
        await auth("request-password-reset", { email: "forgetful@example.com" });
        const token = (await emailTo("forgetful@example.com", /Reset/)).match(/token=(\S+)/)![1];

        const change = () => auth("reset-password", { token, newPassword: "Brand-New8Pass" });
        expect((await auth("reset-password", { token, newPassword: "weakpassword" })).status).toBe(400);
        expect((await change()).status).toBe(200);
        expect(await me(cookie)).toBeNull();
        expect((await login("forgetful@example.com")).status).toBe(401);
        expect((await login("forgetful@example.com", "Brand-New8Pass")).status).toBe(200);
        expect((await change()).status).toBe(400);
    });

    it("ends the session on the server at sign out", async () => {
        const cookie = await newMember("leaver");
        expect((await auth("sign-out", {}, { cookie })).status).toBe(200);
        expect(await me(cookie)).toBeNull();
    });

    it("deletes the account and everything it owned", async () => {
        const cookie = await newMember("goner");
        const as = (body: object) => request("/", body, { cookie, method: "PUT" });
        expect((await saveHill(as({ alert_threshold: 70 }), at(hill))).status).toBe(200);
        expect((await rateDay(as({ hill_id: hill, day: torontoDay(), rating: 4 }), undefined)).status).toBe(200);
        expect((await postReport(as({ condition: "powder" }), at(hill))).status).toBe(201);

        expect((await auth("delete-user", { password: "wrong password!" }, { cookie })).status).toBe(400);
        expect(await me(cookie)).not.toBeNull();
        expect((await auth("delete-user", { password: PASSWORD }, { cookie })).status).toBe(200);
        expect(await me(cookie)).toBeNull();
        const [left] = await sql`
            SELECT (SELECT count(*) FROM "user" WHERE name = 'goner')::int AS users, (SELECT count(*) FROM saved_hills)::int AS saved,
                   (SELECT count(*) FROM day_ratings)::int AS ratings, (SELECT count(*) FROM condition_reports)::int AS reports`;
        expect(left).toEqual({ users: 0, saved: 0, ratings: 0, reports: 0 });
    });
});

describe("member data", () => {
    it("keeps one member's hills and ratings from another", async () => {
        const [alice, bob] = [await newMember("alice"), await newMember("bob")];
        const get = (cookie: string) => request("/", undefined, { cookie, method: "GET" });
        const put = (cookie: string, body: object) => request("/", body, { cookie, method: "PUT" });
        const today = torontoDay();

        await saveHill(put(alice, { alert_threshold: 80 }), at(hill));
        await rateDay(put(alice, { hill_id: hill, day: today, rating: 5 }), undefined);
        expect(await data(await savedHills(get(alice), undefined))).toEqual([{ hill_id: hill, alert_threshold: 80 }]);
        expect(await data(await ratings(get(alice), undefined))).toEqual([{ hill_id: hill, hill: "Hill", day: today, rating: 5 }]);

        // Bob sees none of it, and his own writes and deletes leave it alone, even if he names Alice.
        expect(await data(await savedHills(get(bob), undefined))).toEqual([]);
        expect(await data(await ratings(get(bob), undefined))).toEqual([]);
        const [{ id: aliceId }] = await sql`SELECT id FROM "user" WHERE name = 'alice'`;
        await saveHill(put(bob, { alert_threshold: 10, member_id: aliceId }), at(hill));
        await rateDay(put(bob, { hill_id: hill, day: today, rating: 1, member_id: aliceId }), undefined);
        await removeHill(request("/", undefined, { cookie: bob, method: "DELETE" }), at(hill));
        expect(await data(await savedHills(get(alice), undefined))).toEqual([{ hill_id: hill, alert_threshold: 80 }]);
        expect((await data(await ratings(get(alice), undefined)))[0].rating).toBe(5);
    });

    it("answers 401 from every member route without a valid session", async () => {
        const routes = import.meta.glob<Record<string, (req: Request, ctx: unknown) => Promise<Response>>>("../src/app/api/me/**/route.ts", { eager: true });
        expect(Object.keys(routes)).toHaveLength(3);
        const handlers = Object.entries(routes).flatMap(([file, r]) =>
            ["GET", "POST", "PUT", "PATCH", "DELETE"].filter((m) => r[m]).map((m) => [`${m} ${file}`, r[m]] as const));
        expect(handlers).toHaveLength(5);
        for (const [name, handler] of [...handlers, ["POST report", postReport] as const]) {
            for (const cookie of [undefined, "__Secure-better-auth.session_token=forged.signature"]) {
                const method = name.split(" ")[0];
                const res = await (handler as (req: Request, ctx: unknown) => Promise<Response>)(
                    request("/", method === "GET" ? undefined : { alert_threshold: 5 }, { cookie, method }), at(hill));
                expect(res.status, name).toBe(401);
            }
        }
    });

    it("rejects bad thresholds, ratings and days", async () => {
        const cookie = await newMember("tester");
        const put = (body: object) => request("/", body, { cookie, method: "PUT" });
        for (const t of [0, 101, 5.5, "80"]) expect((await saveHill(put({ alert_threshold: t }), at(hill))).status).toBe(400);
        const today = torontoDay();
        for (const bad of [{ rating: 0 }, { rating: 6 }, { rating: "5" }, { day: "2099-01-01" }, { day: "2020-01-01" }, { day: "2026-02-31" }, { day: 5 }]) {
            expect((await rateDay(put({ hill_id: hill, day: today, rating: 3, ...bad }), undefined)).status).toBe(400);
        }
        expect((await saveHill(put({}), at(999_999))).status).toBe(404);
    });

    it("shows a report under the username and never the email", async () => {
        const cookie = await newMember("reporter");
        expect((await postReport(request("/", { condition: "icy", user_score: 3 }, { cookie }), at(hill))).status).toBe(201);
        expect((await postReport(request("/", { condition: "icy" }, { cookie }), at(hill))).status).toBe(429);
        const text = await (await hillReports(request("/", undefined, { method: "GET" }), at(hill))).text();
        expect(JSON.parse(text).data[0]).toMatchObject({ username: "reporter", condition: "icy", user_score: 3 });
        expect(text).not.toContain("@example.com");
    });
});

it("keeps public pages up when accounts are not set up", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    try {
        expect((await login("ada@example.com")).status).toBe(503);
        expect(await me("x=y")).toBeNull();
    } finally {
        vi.unstubAllEnvs();
    }
});

it("keeps the names on reports posted before the move to Better Auth", async () => {
    const old = await openTestDatabase();
    try {
        await old.exec(readFileSync("src/sql-schema/schema.sql", "utf8"));
        await old.exec(`
            INSERT INTO hills (name, location, latitude, longitude, open_time, close_time) VALUES ('Old', 'ON', 44, -79, '9:00', '21:00');
            INSERT INTO users (username, password_hash) VALUES ('oldtimer', 'scrypt$00$00');
            INSERT INTO condition_reports (hill_id, user_id, condition) VALUES (1, 1, 'packed');`);
        await migrate(old.sql);
        const reports = await data(await hillReports(request("/", undefined, { method: "GET" }), at(1)));
        expect(reports).toMatchObject([{ username: "oldtimer", condition: "packed" }]);
        expect(await old.sql`SELECT 1 FROM users`).toHaveLength(1);
    } finally {
        pointClientAt(handle);
    }
});
