import { sql } from "@/db-connection/db";
import { isCronRequest } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request){
  if (!isCronRequest(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    console.log("Cleanup cutoff:", new Date());

    await sql`BEGIN`;

    await sql`
      DELETE FROM hill_conditions
      WHERE timestamp < date_trunc('hour', timezone('America/Toronto', now()))
    `;

    await sql`
      DELETE FROM powder_prediction_score
      WHERE timestamp < date_trunc('hour', timezone('America/Toronto', now()))
    `;

    await sql`COMMIT`;

    return Response.json({
      success: true,
      message: "Old forecast hours removed"
    });

  } catch (error) {
    try {
      await sql`ROLLBACK`;
    } catch { }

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