import { sql } from "@/db-connection/db";
import { REPORT_SOURCES, type ReportSource } from "@/lib/base-reports";
import { isCronRequest } from "@/lib/cron-auth";
import { robotsAllow } from "@/lib/robots";

export const dynamic = "force-dynamic";

const AGENT = "PowderPredictor";

const get = (url: string) =>
    fetch(url, { headers: { "User-Agent": `${AGENT}/1.0` }, cache: "no-store", signal: AbortSignal.timeout(20_000) });

async function robotsPermit(url: string) {
    const { origin, pathname } = new URL(url);
    const res = await get(`${origin}/robots.txt`);
    if (res.status === 404) return true;
    return res.ok && robotsAllow(await res.text(), AGENT, pathname);
}

/** Takes the hill's turn if its page was not requested in the last 12 hours. Safe if two syncs overlap. */
async function claim(hillId: number, now: Date) {
    const rows = await sql`
        INSERT INTO base_fetches (hill_id, fetched_at) VALUES (${hillId}, ${now.toISOString()})
        ON CONFLICT (hill_id) DO UPDATE SET fetched_at = EXCLUDED.fetched_at
        WHERE base_fetches.fetched_at <= EXCLUDED.fetched_at - interval '12 hours'
        RETURNING hill_id`;
    return rows.length > 0;
}

async function readReport(hillId: number, source: ReportSource, now: Date) {
    if (!(await robotsPermit(source.url))) throw new Error("robots.txt does not allow this page");
    const res = await get(source.url);
    if (!res.ok) throw new Error(`Report page answered ${res.status}`);
    const { low, high, isOpen } = source.parse(await res.text());
    await sql`
        INSERT INTO base_reports (hill_id, base_low_cm, base_high_cm, is_open, source_url, observed_at)
        VALUES (${hillId}, ${low}, ${high}, ${isOpen}, ${source.url}, ${now.toISOString()})`;
}

export async function GET(req: Request) {
    if (!isCronRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const now = new Date();
        const hills = await sql`SELECT id, name FROM hills`;
        const failed: string[] = [];
        let read = 0;
        for (const source of REPORT_SOURCES) {
            const hill = hills.find((h) => h.name === source.hill);
            if (!hill || !(await claim(hill.id, now))) continue;
            try {
                await readReport(hill.id, source, now);
                read++;
            } catch (error) {
                console.error(`Base report failed for ${source.hill}:`, error);
                failed.push(source.hill);
            }
        }
        if (failed.length > 0) {
            return Response.json({ success: false, message: `Could not read ${failed.length} base reports`, failed }, { status: 502 });
        }
        return Response.json({ success: true, message: `Read ${read} base reports` });
    } catch (error) {
        console.error("Base report sync failed:", error);
        return Response.json({ success: false, message: "Base reports failed to sync" }, { status: 500 });
    }
}
