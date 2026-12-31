import { expect, vi } from "vitest";
import { GET as authGet, POST as authPost } from "@/app/api/auth/[...all]/route";

const ORIGIN = "http://localhost:3000";
export const PASSWORD = "correct horse battery";

type Email = { to: string[]; subject: string; text: string };
export const inbox: Email[] = [];

/** Catches email on its way to Resend. Any other request fails the test. */
export function catchEmail() {
    inbox.length = 0;
    vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
        if (url !== "https://api.resend.com/emails") throw new Error(`Unexpected request to ${url}`);
        inbox.push(JSON.parse(init.body));
        return Response.json({ id: "test" });
    });
}

export async function emailTo(address: string, subject: RegExp) {
    const find = () => inbox.findLast((e) => e.to[0] === address && subject.test(e.subject));
    await vi.waitFor(() => expect(find()).toBeDefined());
    return find()!.text;
}

let nextIp = 0;
/** A different client address on each call, so tests do not share a rate limit by accident. */
export const freshIp = () => `203.0.${Math.floor(++nextIp / 250)}.${(nextIp % 250) + 1}`;

type Options = { cookie?: string; ip?: string; method?: string };

export function request(path: string, body?: object, { cookie, ip = freshIp(), method = "POST" }: Options = {}) {
    return new Request(`${ORIGIN}${path}`, {
        method,
        body: body ? JSON.stringify(body) : undefined,
        headers: {
            origin: ORIGIN,
            "x-vercel-forwarded-for": ip,
            ...(body && { "content-type": "application/json" }),
            ...(cookie && { cookie }),
        },
    });
}

export const auth = (path: string, body: object = {}, options?: Options) => authPost(request(`/api/auth/${path}`, body, options));

/** The Cookie header a browser would send back after this response. */
export const cookieFrom = (res: Response) =>
    res.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !c.endsWith("=")).join("; ");

export const signUp = (name: string, options?: Options) =>
    auth("sign-up/email", { name, email: `${name}@example.com`, password: PASSWORD, callbackURL: "/account" }, options);

/** Signs up, follows the emailed link, and returns the session cookie. */
export async function newMember(name: string) {
    expect((await signUp(name)).status).toBe(200);
    const link = (await emailTo(`${name}@example.com`, /Confirm/)).match(/http\S+/)![0];
    const res = await authGet(new Request(link, { headers: { "x-vercel-forwarded-for": freshIp() } }));
    expect(res.status).toBe(302);
    const cookie = cookieFrom(res);
    expect(cookie).toContain("session_token");
    return cookie;
}
