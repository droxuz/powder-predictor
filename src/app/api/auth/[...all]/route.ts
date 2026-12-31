import { getAuth } from "@/db-connection/auth";
import { fail, tooMany } from "@/lib/replies";

export const dynamic = "force-dynamic";

/** The Better Auth routes this site uses. Its others, such as update-user and list-sessions, stay closed. */
const OPEN = new Set([
    "POST sign-up/email",
    "POST sign-in/email",
    "POST sign-out",
    "POST delete-user",
    "POST request-password-reset",
    "POST reset-password",
    "POST send-verification-email",
    "GET verify-email",
]);

async function handle(req: Request) {
    const path = new URL(req.url).pathname.replace(/^\/api\/auth\//, "");
    if (!OPEN.has(`${req.method} ${path}`)) return fail("Not found.", 404);
    const auth = getAuth();
    if (!auth) return fail("Accounts are not set up yet.", 503);
    const res = await auth.handler(req);
    // Better Auth names its wait X-Retry-After. Send the standard header.
    const wait = res.headers.get("x-retry-after");
    return wait ? tooMany(Number(wait)) : res;
}

export { handle as GET, handle as POST };
