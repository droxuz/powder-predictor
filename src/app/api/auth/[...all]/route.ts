import { getAuth } from "@/db-connection/auth";
import { fail, tooMany } from "@/lib/replies";

export const dynamic = "force-dynamic";

async function handle(req: Request) {
    const auth = getAuth();
    if (!auth) return fail("Accounts are not set up yet.", 503);
    const res = await auth.handler(req);
    // Better Auth names its wait X-Retry-After. Send the standard header.
    const wait = res.headers.get("x-retry-after");
    return wait ? tooMany(Number(wait)) : res;
}

export { handle as GET, handle as POST };
