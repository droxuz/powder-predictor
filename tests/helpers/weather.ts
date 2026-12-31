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
