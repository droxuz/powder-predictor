import { getAuth } from "@/db-connection/auth";
import { fail } from "@/lib/replies";

export const dynamic = "force-dynamic";

async function handle(req: Request) {
    const auth = getAuth();
    return auth ? auth.handler(req) : fail("Accounts are not set up yet.", 503);
}

export { handle as GET, handle as POST };
