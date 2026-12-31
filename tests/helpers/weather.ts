import { vi } from "vitest";
import { torontoDay } from "@/lib/toronto";
import type { WeatherHour } from "@/lib/open-meteo";

type Fields = Partial<Omit<WeatherHour, "time">>;
export type TestHour = Required<Fields> & { unix: number };

const CALM: Required<Fields> = {
    temperature_2m: -5, wind_speed_10m: 8, wind_gusts_10m: 15, snowfall: 0, rain: 0, snow_depth: 0.4,
};

/** `count` hours of calm cold weather from `start`; `change` gets the hour's index and overrides fields. */
export const hoursFrom = (start: string, count: number, change: (index: number) => Fields): TestHour[] =>
    Array.from({ length: count }, (_, i) => ({ ...CALM, ...change(i), unix: Date.parse(start) / 1000 + i * 3600 }));

/** The hours as Open-Meteo would send them. */
export const openMeteoBody = (hours: TestHour[]) => ({
    hourly: {
        time: hours.map((h) => h.unix),
        ...Object.fromEntries(Object.keys(CALM).map((k) => [k, hours.map((h) => h[k as keyof typeof CALM])])),
    },
});

export const cron = (path = "http://localhost/api") =>
    new Request(path, { headers: { authorization: "Bearer test-token" } });

/** Weather for the hour starting at a UTC ISO time. */
export type Change = (time: string) => Fields;

/** Answers Open-Meteo requests with the days they ask for, counted from today in winter Toronto time. */
export function serveWeather(change: Change) {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
        const pastDays = Number(new URL(url).searchParams.get("past_days"));
        const start = Date.parse(`${torontoDay()}T05:00:00Z`) - pastDays * 86_400_000;
        const iso = (i: number) => new Date(start + i * 3_600_000).toISOString();
        return Response.json(openMeteoBody(hoursFrom(iso(0), (pastDays + 7) * 24, (i) => change(iso(i)))));
    }));
}
