import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sql = vi.hoisted(() =>
    Object.assign(vi.fn(), { transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)) }));
vi.mock("@/db-connection/db", () => ({ sql }));

import { GET as cleanUp } from "@/app/api/clean-up-weather/route";
import { GET as score } from "@/app/api/predictor-score/route";
import { GET as sync } from "@/app/api/sync-weather/route";
import { GET as listHills } from "@/app/api/hills/route";
import { GET as getHill } from "@/app/api/hills/[id]/route";

const request = (authorization?: string) =>
    new Request("http://localhost/api", { headers: authorization ? { authorization } : {} });

beforeEach(() => {
    sql.mockReset().mockResolvedValue([]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe.each([
    ["clean-up-weather", cleanUp],
    ["predictor-score", score],
    ["sync-weather", sync],
])("%s", (_name, handler) => {
    it("accepts the configured token", async () => {
        vi.stubEnv("SECRET_KEY_CRON", "test-token");
        expect((await handler(request("Bearer test-token"))).status).toBe(200);
    });

    it.each([undefined, "Bearer wrong", "test-token"])("rejects authorization %s", async (header) => {
        vi.stubEnv("SECRET_KEY_CRON", "test-token");
        expect((await handler(request(header))).status).toBe(401);
        expect(sql).not.toHaveBeenCalled();
    });

    it.each([
        ["unset", undefined, "Bearer undefined"],
        ["empty", "", "Bearer "],
    ])("rejects everyone when the secret is %s", async (_case, secret, header) => {
        vi.stubEnv("SECRET_KEY_CRON", secret);
        expect((await handler(request(header))).status).toBe(401);
        expect(sql).not.toHaveBeenCalled();
    });
});

describe("database failures", () => {
    const detail = "connection to db.internal.example failed";

    it.each([
        ["hills", () => listHills()],
        ["hills/[id]", () => getHill(request(), { params: Promise.resolve({ id: "1" }) })],
        ["clean-up-weather", () => cleanUp(request("Bearer test-token"))],
    ])("%s returns 500 without the database error", async (_name, call) => {
        vi.stubEnv("SECRET_KEY_CRON", "test-token");
        sql.mockRejectedValue(new Error(detail));
        const res = await call();
        expect(res.status).toBe(500);
        expect(await res.text()).not.toContain(detail);
    });
});
