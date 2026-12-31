/** One hour of weather for a hill. `time` is a UTC ISO instant. */
export type WeatherHour = {
    time: string;
    temperature_2m: number | null;
    wind_speed_10m: number | null;
    wind_gusts_10m: number | null;
    /** Rain and showers, mm. */
    rain: number | null;
    /** cm */
    snowfall: number | null;
    /** Metres, as Open-Meteo reports it. */
    snow_depth: number | null;
};

const HOURLY = "temperature_2m,wind_speed_10m,wind_gusts_10m,snowfall,rain,showers,snow_depth";

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

export function parseHourly(body: unknown): WeatherHour[] {
    const hourly = (body as { hourly?: Record<string, unknown[]> } | null)?.hourly;
    if (!Array.isArray(hourly?.time) || hourly.time.length === 0) throw new Error("Open-Meteo sent no hourly data");

    return hourly.time.map((time, i) => {
        if (typeof time !== "number") throw new Error("Open-Meteo sent a time that is not a unix second");
        const at = (key: string) => num(hourly[key]?.[i]);
        const rain = at("rain");
        const showers = at("showers");
        return {
            time: new Date(time * 1000).toISOString(),
            temperature_2m: at("temperature_2m"),
            wind_speed_10m: at("wind_speed_10m"),
            wind_gusts_10m: at("wind_gusts_10m"),
            rain: rain === null && showers === null ? null : (rain ?? 0) + (showers ?? 0),
            snowfall: at("snowfall"),
            snow_depth: at("snow_depth"),
        };
    });
}

export type Place = { latitude: number; longitude: number };

async function hourlyFrom(host: string, place: Place, range: string) {
    // Unix time keeps every hour unambiguous across clock changes. The zone only sets where days begin.
    const res = await fetch(
        `https://${host}?latitude=${place.latitude}&longitude=${place.longitude}&hourly=${HOURLY}` +
            `&${range}&timeformat=unixtime&timezone=America%2FToronto`,
        { cache: "no-store", signal: AbortSignal.timeout(20_000) },
    );
    if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}`);
    return parseHourly(await res.json());
}

/** Archived hours for whole Ontario days, both ends included. */
export const fetchArchive = (place: Place, start: string, end: string) =>
    hourlyFrom("archive-api.open-meteo.com/v1/archive", place, `start_date=${start}&end_date=${end}`);

/** The most past days the forecast API serves. */
export const MAX_PAST_DAYS = 92;

/** Hours from `pastDays` days ago to seven days from the start of today, in Ontario days. */
export const fetchForecast = (place: Place, pastDays: number) =>
    hourlyFrom("api.open-meteo.com/v1/forecast", place, `forecast_days=7&past_days=${pastDays}`);
