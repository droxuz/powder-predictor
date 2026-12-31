import { hillSummaries } from "@/db-connection/hill-summaries";
import { fail, okPublic } from "@/lib/replies";

export const dynamic = "force-dynamic";

export async function GET() {
    try {
        return okPublic(await hillSummaries(new Date()));
    } catch (error) {
        console.error("Failed to fetch hills:", error);
        return fail("Failed to fetch hills", 500);
    }
}
