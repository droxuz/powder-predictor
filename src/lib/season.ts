import { type OpeningHours, dayScores, emptyHill, runHill } from "./hill-model.ts";
import type { WeatherHour } from "./open-meteo.ts";

const DAY = 86_400_000;

/** November 1 to April 15. */
export const SEASON_DAYS = 166;

export type SeasonDay = { season: number; day: number };

/** Places a YYYY-MM-DD date in its winter, named for the year it starts in. Null outside the ski season. */
export function seasonDay(date: string): SeasonDay | null {
    const [year, month] = date.split("-").map(Number);
    const season = month >= 11 ? year : year - 1;
    const day = Math.round((Date.parse(date) - Date.UTC(season, 10, 1)) / DAY);
    return day < SEASON_DAYS ? { season, day } : null;
}

/** The archive dates one winter needs, with a month of lead-in so the snowpack starts right. */
export const winterDates = (season: number) => ({ start: `${season}-10-01`, end: `${season + 1}-04-15` });

/** Day scores for one winter of archived hours, from the model alone. */
export function winterScores(hours: WeatherHour[], hill: OpeningHours, season: number) {
    return [...dayScores(runHill(emptyHill(), hours, hill).scored)].flatMap(([date, score]) => {
        const at = seasonDay(date);
        return at?.season === season ? [{ day: at.day, score }] : [];
    });
}
