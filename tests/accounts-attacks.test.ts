import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as authGet, POST as authPost } from "@/app/api/auth/[...all]/route";
import { GET as session } from "@/app/api/session/route";
import { sql } from "@/db-connection/db";
import { PASSWORD, auth, catchEmail, cookieFrom, freshIp, inbox, newMember, request, signUp } from "./helpers/auth";
import { useTestDatabase } from "./helpers/db";

beforeAll(async () => {
    await useTestDatabase();
    catchEmail();
});

const register = (fields: object) => auth("sign-up/email", { name: "mallory", email: "mallory@example.com", password: PASSWORD, ...fields });
const usersNamed = async (name: string) => (await sql`SELECT 1 FROM "user" WHERE name = ${name}`).length;

describe("sign-up attacks", () => {
    it("gives a username to one member only, even when sign-ups race", async () => {
        const race = await Promise.all([1, 2, 3, 4, 5].map((n) => register({ name: "only_one", email: `race${n}@example.com` })));
        expect(race.filter((r) => r.ok)).toHaveLength(1);
        expect(await usersNamed("only_one")).toBe(1);

        const late = await register({ name: "only_one", email: "late@example.com" });
        expect(late.status).toBe(400);
        expect((await late.json()).message).toBe("That username is taken.");
    });

    it.each([
        ["a stored image", { image: "x".repeat(100_000) }],
        ["an overlong email", { email: `${"a".repeat(300)}@example.com` }],
        ["a password object", { password: { $ne: "" } }],
        ["a name array", { name: ["mallory"] }],
        ["an email with a header in it", { email: "a@example.com\nBcc: b@example.com" }],
    ])("refuses %s", async (_, fields) => {
        expect((await register(fields)).status).toBe(400);
        expect(await usersNamed("mallory")).toBe(0);
    });

    it("ignores fields a visitor must not set", async () => {
        expect((await register({ name: "sneaky", email: "sneaky@example.com", emailVerified: true, id: "1" })).status).toBe(200);
        const [user] = await sql`SELECT id, "emailVerified" FROM "user" WHERE name = 'sneaky'`;
        expect(user.id).not.toBe("1");
        expect(user.emailVerified).toBe(false);
    });
});

describe("session attacks", () => {
    it.each([{}, { password: "" }, { password: "Wrong-Pass1" }])("keeps the account when deletion comes with %j", async (body) => {
        const name = `keep_${Object.values(body)[0]?.length ?? "none"}`;
        const cookie = await newMember(name);
        expect((await auth("delete-user", body, { cookie })).status).toBe(400);
        expect(await usersNamed(name)).toBe(1);
    });

    it("refuses a session cookie with a changed signature", async () => {
        const cookie = await newMember("forged");
        const res = await session(request("/api/session", undefined, { cookie: cookie.replace(/\.[^;]*/, ".AAAA"), method: "GET" }));
        expect((await res.json()).data).toBeNull();
    });

    it("refuses a log-in sent from another site", async () => {
        const req = request("/api/auth/sign-in/email", { email: "forged@example.com", password: PASSWORD });
        req.headers.set("origin", "https://evil.example");
        expect((await authPost(req)).status).toBe(403);
    });

    it.each(["get-session", "list-sessions", "list-accounts", "ok"])("keeps GET %s closed", async (path) => {
        const req = new Request(`http://localhost:3000/api/auth/${path}`, { headers: { "x-vercel-forwarded-for": freshIp() } });
        expect((await authGet(req)).status).toBe(404);
    });

    it.each(["update-user", "change-password", "change-email", "sign-in/social"])("keeps POST %s closed", async (path) => {
        expect((await auth(path, {})).status).toBe(404);
    });
});

describe("with email turned off", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
    });

    it("signs a new member straight in, sends nothing, and offers no reset", async () => {
        vi.stubEnv("NEXT_PUBLIC_EMAIL_ENABLED", "");
        vi.resetModules();
        const { POST } = await import("@/app/api/auth/[...all]/route");
        const { GET } = await import("@/app/api/session/route");
        const post = (path: string, body: object) => POST(request(`/api/auth/${path}`, body));
        const sent = inbox.length;
        const account = { name: "no_email", email: "no_email@example.com", password: PASSWORD };

        const joined = await post("sign-up/email", account);
        expect(joined.status).toBe(200);
        const who = await GET(request("/api/session", undefined, { cookie: cookieFrom(joined), method: "GET" }));
        expect((await who.json()).data.name).toBe("no_email");

        expect((await post("sign-in/email", account)).status).toBe(200);
        expect((await post("sign-up/email", { ...account, name: "someone_else" })).status).toBe(422);
        expect((await post("request-password-reset", account)).status).toBe(400);
        expect((await post("send-verification-email", account)).status).toBe(400);
        expect(inbox).toHaveLength(sent);
    });

    it("asks those members to confirm once email is turned on", async () => {
        expect((await auth("sign-in/email", { email: "no_email@example.com", password: PASSWORD })).status).toBe(403);
        expect((await signUp("after_email")).status).toBe(200);
    });
});
