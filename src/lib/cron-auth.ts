import { createHash, timingSafeEqual } from "node:crypto";

const sha256 = (text: string) => createHash("sha256").update(text).digest();

/** True when the request carries the cron bearer token. Always false if SECRET_KEY_CRON is unset. */
export function isCronRequest(req: Request): boolean {
    const secret = process.env.SECRET_KEY_CRON;
    if (!secret) return false;
    return timingSafeEqual(sha256(req.headers.get("authorization") ?? ""), sha256(`Bearer ${secret}`));
}
