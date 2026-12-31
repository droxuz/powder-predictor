import type { WeatherHour } from "./open-meteo.ts";
import { type Hour, type HillState, type ScoreParts, newState, powderScore, stepHill, stepMadeBase } from "./powder-score.ts";
import { clockMinutes, torontoDay, torontoMinutes } from "./toronto.ts";

/** Snow on one hill: the natural snowpack and surface, plus machine-made base in cm. */
export type ModelState = HillState & { made: number };

export type OpeningHours = { open_time: string; close_time: string };

export type ScoredHour = { time: string; day: string; open: boolean; baseCm: number; freshCm: number; parts: ScoreParts };

export const emptyHill = (): ModelState => ({ ...newState(), made: 0 });

/** Natural snow plus snowmaking, in cm. */
const modelBase = (s: ModelState) => s.natDepth + s.made;

const GROOM_AT = 4 * 60;

/**
 * Steps a hill through consecutive hours of weather and scores each one.
 * `baseAt` can replace the modelled base with a better one, such as a hill's own report.
 */
export function runHill(
    start: ModelState,
    hours: WeatherHour[],
    hill: OpeningHours,
    baseAt: (time: string, modelCm: number) => number = (_time, modelCm) => modelCm,
) {
    const opens = clockMinutes(hill.open_time);
    const closes = clockMinutes(hill.close_time);
    let state = start;
    let temp = 0;
    const scored: ScoredHour[] = [];

    for (const w of hours) {
        const at = new Date(w.time);
        const minute = torontoMinutes(at);
        // A gap in the weather keeps the last temperature, so the snowpack still ages.
        temp = w.temperature_2m ?? temp;
        const wind = w.wind_speed_10m ?? 0;
        const hour: Hour = {
            temp,
            wind,
            gust: w.wind_gusts_10m ?? wind,
            snowfallCm: w.snowfall ?? 0,
            rainMm: w.rain ?? 0,
            open: minute >= opens && minute < closes,
            groom: minute === GROOM_AT,
        };
        state = { ...stepHill(state, hour), made: stepMadeBase(state.made, temp) };
        if (w.temperature_2m === null) continue;

        const baseCm = baseAt(w.time, modelBase(state));
        scored.push({
            time: w.time,
            day: torontoDay(at),
            open: hour.open,
            baseCm,
            freshCm: state.freshDepth,
            parts: powderScore(state, hour, baseCm),
        });
    }
    return { state, scored };
}

/** The mean score over each day's opening hours: the one number that stands for a day. */
export function dayScores(scored: ScoredHour[]): Map<string, number> {
    const days = new Map<string, number[]>();
    for (const h of scored) if (h.open) days.set(h.day, [...(days.get(h.day) ?? []), h.parts.score]);
    return new Map([...days].map(([day, s]) => [day, s.reduce((a, x) => a + x, 0) / s.length]));
}
