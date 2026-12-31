import type { CSSProperties, ReactNode } from "react";
import SiteNav from "@/components/SiteNav";
import type { Weather } from "@/lib/hills";

// Integer hash in [0, 1): identical on server and client, so hydration matches.
const rand = (i: number, seed: number) => {
    let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(seed, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const n = (v: number) => v.toFixed(2);

const COUNT: Record<Weather, number> = { snow: 80, rain: 110, sun: 0, night: 45 };

// [x, ground y] points along the front ridge
const TREES = [[200, 185], [235, 198], [268, 209], [1240, 209], [1270, 201], [1300, 202]];

export default function WeatherSky({
    weather,
    wind = 0,
    orb,
    children,
}: {
    weather: Weather;
    wind?: number | null;
    /** What the sun/moon has to stay clear of, besides the text. */
    orb?: "beside-score" | "above-card";
    children: ReactNode;
}) {
    return (
        <section className={`sky sky-${weather}`} style={{ "--wind": Math.min(wind ?? 0, 70) } as CSSProperties}>
            <div className="relative z-10"><SiteNav /></div>

            {/* Out of the flow, so it never moves the page text. Placed by .orb in globals.css. */}
            {(weather === "sun" || weather === "night") && (
                <div className={orb ? `orb orb-${orb}` : "orb"}>
                    <div className={weather === "sun" ? "sun" : "moon"} aria-hidden />
                </div>
            )}

            <div className="fx" aria-hidden>
                {Array.from({ length: COUNT[weather] }, (_, i) => (
                    <i
                        key={i}
                        style={{
                            left: `${n(rand(i, 1) * 100)}%`,
                            "--y": `${n(rand(i, 4) * 60)}%`,
                            "--s": `${n(2 + rand(i, 2) * 5)}px`,
                            "--d": `${n(weather === "rain" ? 0.5 + rand(i, 3) * 0.5 : 6 + rand(i, 3) * 8)}s`,
                            animationDelay: `${n(-rand(i, 5) * 14)}s`,
                        } as CSSProperties}
                    />
                ))}
            </div>

            <svg className="ridge" viewBox="0 0 1440 300" aria-hidden>
                <path
                    fill="rgba(255,255,255,0.65)"
                    d="M0 300V170l120-70 90 50 130-110 130 90 90-40 140 80 120-110 140 90 120-70 120 60 120-70 120 60v170Z"
                />
                <path
                    fill="var(--snow)"
                    d="M0 300V230l180-60 140 50 200-70 200 80 180-50 200 60 180-50 160 30v80Z"
                />
                <path
                    fill="var(--pine)"
                    d={TREES.map(([x, y]) => `M${x - 10} ${y}l10-30 10 30Z`).join("")}
                />
            </svg>

            <div className="relative z-10">{children}</div>
        </section>
    );
}
