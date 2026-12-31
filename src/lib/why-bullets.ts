import { SCORE, type ScoreParts } from "./powder-score.ts";

export type BestHour = Omit<ScoreParts, "score"> & { baseCm: number; freshCm: number; temp: number; rainMm: number };

const cm = (value: number) => `${Math.round(value)} cm`;

function snowBullet({ freshCm, density }: BestHour) {
    if (freshCm < 1) return "No fresh snow, so expect groomed runs";
    const feel = density < 100 ? "light and dry" : density < 150 ? "a bit dense" : "heavy";
    return `${cm(freshCm)} of untracked snow, ${feel}`;
}

function surfaceBullet({ surface, temp, rainMm }: BestHour) {
    if (surface >= 0.9) return "Surface should be soft and grippy";
    if (rainMm > 0.1) return "Rain is soaking the surface";
    if (temp > 1) return `${temp.toFixed(0)} °C makes for slushy snow`;
    return surface < 0.6 ? "Melted snow has frozen into ice" : "Some icy patches";
}

/** Up to three reasons for a day's score, read from the parts of its best hour. */
export function whyBullets(hour: BestHour): string[] {
    if (hour.base === 0) return [`Not skiable: about ${cm(hour.baseCm)} of base, and it takes ${SCORE.baseMin} cm to start`];

    const reasons = [];
    if (hour.base < 0.9) reasons.push(`Thin base of about ${cm(hour.baseCm)}`);
    if (hour.lift < 0.95) reasons.push(hour.lift < 0.5 ? "Strong gusts will likely close lifts" : "Gusts may slow some lifts");
    return [snowBullet(hour), ...reasons, surfaceBullet(hour)].slice(0, 3);
}
