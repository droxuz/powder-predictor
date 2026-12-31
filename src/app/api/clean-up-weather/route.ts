import { sql } from "@/db-connection/db";
import { isCronRequest } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request){
  if (!isCronRequest(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await sql.transaction([
      sql`DELETE FROM hill_conditions WHERE timestamp < date_trunc('hour', now())`,
      sql`DELETE FROM powder_prediction_score WHERE timestamp < date_trunc('hour', now())`,
    ]);

    return Response.json({
      success: true,
      message: "Old forecast hours removed"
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
