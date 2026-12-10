export type LiftRisk = "Low" | "Moderate" | "High" | null;

export type HillOverview = {
    id: number;
    name: string;
    location: string | null;
    description: string | null;
    daily_snowfall: number | null;
    daily_rain: number | null;
    min_temp: number | null;
    max_temp: number | null;
    max_wind: number | null;
    max_powder_score: number | null;
    avg_powder_score: number | null;
    lift_risk: LiftRisk;
    best_window: string | null;
    why_bullets: string[] | null;
    open_time: string | null;
    close_time: string | null;
};

export type HourlySlot = {
    hour: number;
    timestamp: string;
    powder_score: number | null;
    temperature_2m: number | null;
    wind_speed_10m: number | null;
    wind_gusts_10m: number | null;
    snowfall: number | null;
    rain: number | null;
    snow_depth: number | null;
};

export type HillDetail = Omit<HillOverview, "best_window" | "why_bullets"> & {
    hourly: HourlySlot[];
};

export type Weather = "snow" | "rain" | "sun" | "night";

const torontoClock = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
});

/** Minutes since midnight, Ontario time. */
export function torontoMinutes(at = new Date()) {
    const parts = torontoClock.formatToParts(at);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return get("hour") * 60 + get("minute");
}

const toMinutes = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
};

export function isOpenNow(open: string | null, close: string | null) {
    if (!open || !close) return null;
    const now = torontoMinutes();
    return now >= toMinutes(open) && now < toMinutes(close);
}

export function weatherFrom(snow: number | null, rain: number | null, at = new Date()): Weather {
    const s = snow ?? 0;
    const r = rain ?? 0;
    if (s > 3 || r > 3) return s >= r ? "snow" : "rain";
    const hour = torontoMinutes(at) / 60;
    return hour >= 7 && hour < 17 ? "sun" : "night";
}

export const weatherIcon: Record<Weather, string> = { snow: "❄️", rain: "🌧️", sun: "☀️", night: "🌙" };
export const weatherWord: Record<Weather, string> = { snow: "snowing", rain: "raining", sun: "clear", night: "clear" };

/** The forecast hour closest to now. */
export function currentSlot(hourly: HourlySlot[]) {
    const now = Date.now();
    return hourly.reduce<HourlySlot | null>((best, slot) => {
        const d = Math.abs(new Date(slot.timestamp).getTime() - now);
        return !best || d < Math.abs(new Date(best.timestamp).getTime() - now) ? slot : best;
    }, null);
}

export function tier(score: number | null) {
    if (score === null) return { label: "No data yet", bg: "#C9D3E3", fg: "#1B2A4A" };
    if (score >= 80) return { label: "Powder day", bg: "#2F7D57", fg: "#FFFFFF" };
    if (score >= 65) return { label: "Good enough", bg: "#2A7BC0", fg: "#FFFFFF" };
    if (score >= 45) return { label: "Mixed bag", bg: "#FFC93C", fg: "#1B2A4A" };
    return { label: "Skip it", bg: "#E8453C", fg: "#FFFFFF" };
}

export const fmt = (v: number | null, unit = "", decimals = 0) =>
    v === null ? "--" : `${v.toFixed(decimals)}${unit}`;

/** Forecast hours from now through the next `days` days. */
export function nextHours(hourly: HourlySlot[], days: number) {
    const now = Date.now();
    const end = now + days * 86_400_000;
    return hourly.filter((s) => {
        const t = new Date(s.timestamp).getTime();
        return t >= now && t <= end;
    });
}
