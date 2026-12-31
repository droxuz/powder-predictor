import { blendBase } from "./powder-score.ts";

const DAY = 86_400_000;
const FRESH_DAYS = 5;

/** A row of the latest_bases view. */
export type LatestBases = {
    report_low: number | null; report_high: number | null; report_at: Date | null;
    admin_low: number | null; admin_high: number | null; admin_at: Date | null;
    is_open: boolean | null; is_open_at: Date | null;
};

export type BaseEntry = { low: number; high: number; at: Date };

const isFresh = (at: Date | null, now: Date) => at !== null && now.getTime() - at.getTime() < FRESH_DAYS * DAY;

/** The hill's own report while it is under 5 days old, else the last admin entry, else null for the model. */
export function trustedBase(b: LatestBases, now: Date): BaseEntry | null {
    if (isFresh(b.report_at, now)) return { low: b.report_low!, high: b.report_high!, at: b.report_at! };
    if (b.admin_at) return { low: b.admin_low!, high: b.admin_high!, at: b.admin_at };
    return null;
}

/** Base in cm at `time`: the trusted entry, fading into the model as it ages. */
export function baseDepthAt(entry: BaseEntry | null, time: string, modelCm: number) {
    if (!entry) return modelCm;
    return blendBase((entry.low + entry.high) / 2, (Date.parse(time) - entry.at.getTime()) / DAY, modelCm);
}

/** True only when a recent report or admin entry says the hill is not running. */
export const isClosed = (b: LatestBases, now: Date) => b.is_open === false && isFresh(b.is_open_at, now);

export type ShownBase = { kind: "reported" | "estimated"; low_cm: number; high_cm: number; date: string };

/** What to print for a hill's base. `estimateCm` is the depth used in the current score. */
export function shownBase(entry: BaseEntry | null, estimateCm: number | null, now: Date): ShownBase | null {
    if (entry && isFresh(entry.at, now)) {
        return { kind: "reported", low_cm: entry.low, high_cm: entry.high, date: entry.at.toISOString() };
    }
    if (estimateCm === null) return null;
    const cm = Math.round(estimateCm);
    return { kind: "estimated", low_cm: cm, high_cm: cm, date: now.toISOString() };
}
