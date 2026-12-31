import * as crypto from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { isCronRequest } from "@/lib/cron-auth";

vi.mock("node:crypto", async (original) => {
    const real = await original<typeof crypto>();
    return { ...real, timingSafeEqual: vi.fn(real.timingSafeEqual) };
});

afterEach(() => { vi.unstubAllEnvs(); });

it.each([
    ["Bearer right-secret", true],
    ["Bearer right-secreT", false],
    ["Bearer r", false],
    [`Bearer ${"x".repeat(5000)}`, false],
    [undefined, false],
])("compares %s with the secret in constant time", (authorization, expected) => {
    vi.stubEnv("SECRET_KEY_CRON", "right-secret");
    const compare = vi.mocked(crypto.timingSafeEqual).mockClear();
    const req = new Request("http://localhost", { headers: authorization ? { authorization } : {} });
    expect(isCronRequest(req)).toBe(expected);
    // Hashing first gives both sides one length, so the time shows neither the content nor the length.
    expect(compare).toHaveBeenCalledOnce();
    expect(compare.mock.calls[0].map((side) => side.byteLength)).toEqual([32, 32]);
});
