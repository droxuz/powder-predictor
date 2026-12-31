import { hillSummaries } from "@/db-connection/hill-summaries";

export const dynamic = "force-dynamic";

export async function GET() {
    try {
        return Response.json({ success: true, data: await hillSummaries(new Date()) });
    } catch (error) {
        console.error("Failed to fetch hills:", error);
        return Response.json({ success: false, message: "Failed to fetch hills" }, { status: 500 });
    }
}
