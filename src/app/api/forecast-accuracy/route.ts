import { sql } from "@/db-connection/db";

export const dynamic = "force-dynamic";

/** How far forecast day scores were from the scores archived weather gave later, by days ahead. */
export async function GET() {
    try {
        const data = await sql`
            SELECT lead_days, count(*)::int AS days,
                   avg(abs(forecast_score - actual_score)) AS mean_error,
                   avg(forecast_score - actual_score) AS bias
            FROM forecast_scores
            WHERE actual_score IS NOT NULL
            GROUP BY lead_days
            ORDER BY lead_days`;
        return Response.json({ success: true, data });
    } catch (error) {
        console.error("Failed to fetch forecast accuracy:", error);
        return Response.json({ success: false, message: "Failed to fetch forecast accuracy" }, { status: 500 });
    }
}
