import { sql } from "@/db-connection/db";
import { isCronRequest } from "@/lib/cron-auth";
import { torontoDay } from "@/lib/toronto";

export const dynamic = "force-dynamic";

export async function GET(req: Request){
  if (!isCronRequest(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const today = torontoDay();
    await sql.transaction([
      // Scoring starts from hill_state, so keep every hour the state has not counted yet.
      sql`DELETE FROM hill_conditions c USING hill_state s
          WHERE s.hill_id = c.hill_id AND c.timestamp <= s.as_of
            AND c.timestamp < (${today}::date)::timestamp AT TIME ZONE 'America/Toronto'`,
      sql`DELETE FROM powder_prediction_score
          WHERE timestamp < (${today}::date)::timestamp AT TIME ZONE 'America/Toronto'`,
    ]);

    return Response.json({
      success: true,
      message: "Past forecast days removed"
    });

  } catch (error) {
    console.error("Cleanup failed:", error);

    return Response.json(
      {
        success: false,
        message: "Cleanup failed",
      },
      { status: 500 }
    );
  }
}
