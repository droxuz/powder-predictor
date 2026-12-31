import { currentMember } from "@/db-connection/auth";
import { fail, ok } from "@/lib/replies";

export const dynamic = "force-dynamic";

/** Who is signed in, or null. */
export async function GET(req: Request) {
    try {
        return ok(await currentMember(req));
    } catch (error) {
        console.error("Reading the session failed:", error);
        return fail("Could not check your session", 500);
    }
}
