"use client";

import Link from "next/link";
import WeatherSky from "@/components/WeatherSky";
import ScoreSticker from "@/components/ScoreSticker";
import { useApi } from "@/lib/useApi";
import { type ForecastAccuracy, type HillOverview, betterThan, fmt, weatherFrom, weatherIcon } from "@/lib/hills";

const FACTORS = [
    { title: "Fresh snow", body: "Untracked snow adds up hour by hour until skiers, wind or warmth use it up. Light, cold snow counts most." },
    { title: "Deep base", body: "Under 15 cm of base scores 0. From 40 cm up, the base stops holding a hill back." },
    { title: "Soft surface", body: "Rain and melt that freeze again leave ice. It stays in the score until new snow buries it." },
    { title: "Running lifts", body: "Gusts past 40 km/h start to slow the lifts. By 90 km/h they are likely closed." },
];

export default function Home() {
    const { data: hills } = useApi<HillOverview[]>("/api/hills");
    const { data: accuracy } = useApi<ForecastAccuracy[]>("/api/forecast-accuracy");
    const ahead = Array.isArray(accuracy) ? accuracy.filter((a) => a.lead_days > 0) : [];
    const pick = hills?.find((h) => !h.closed);
    const weather = pick ? weatherFrom(pick.daily_snowfall, pick.daily_rain) : "snow";

    return (
        <>
            <WeatherSky weather={weather} wind={pick?.max_wind} orb="above-card">
                <header className="mx-auto max-w-6xl px-6 pt-10 pb-[clamp(9rem,26vw,22rem)]">
                    <h1 className="max-w-4xl font-display text-[clamp(3rem,9vw,7.5rem)] leading-[0.95]">
                        Where&rsquo;s the good snow today?
                    </h1>
                    <p className="mt-6 max-w-xl text-lg font-semibold opacity-90">
                        Powder Predictor scores every Ontario ski hill hour by hour from the forecast,
                        so you know where to drive before you load the car.
                    </p>
                    <Link
                        href="/hills"
                        className="mt-8 inline-block rounded-full bg-ink px-7 py-4 font-extrabold text-white shadow-[0_5px_0_rgba(0,0,0,0.25)] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
                    >
                        See today&rsquo;s hills
                    </Link>
                </header>
            </WeatherSky>

            <main className="mx-auto max-w-6xl px-6 pb-20">
                {pick && (
                    <Link
                        href={`/hills/${pick.id}`}
                        className="-mt-16 relative z-10 flex flex-wrap items-center gap-6 rounded-[2rem] bg-white p-6 shadow-[0_10px_0_#DCE4F0] sm:flex-nowrap"
                    >
                        <ScoreSticker score={pick.avg_powder_score} />
                        <div>
                            <p className="font-bold text-ink/60">Best bet today {weatherIcon[weather]}</p>
                            <p className="font-display text-3xl sm:text-4xl">{pick.name}</p>
                            <p className="mt-1 font-semibold text-ink/70">
                                {pick.location ?? "Ontario"}
                                {pick.max_temp !== null &&
                                    `. ${fmt(pick.daily_snowfall, " cm", 1)} new snow, ${fmt(pick.min_temp)} to ${fmt(pick.max_temp, "°C")}`}
                                {pick.best_window && `, best from ${pick.best_window}`}
                            </p>
                            {!!pick.better_than_percent && (
                                <p className="mt-1 font-bold text-pine">{betterThan(pick.better_than_percent)}</p>
                            )}
                            <p className="mt-3 font-extrabold text-[#2A7BC0] underline underline-offset-4">Open the forecast</p>
                        </div>
                    </Link>
                )}

                <section className="mt-20">
                    <h2 className="font-display text-3xl sm:text-4xl">What goes into the score</h2>
                    <p className="mt-2 max-w-xl font-semibold text-ink/70">
                        Each hour gets a number from 0 to 100. A well-covered, groomed hill with no new snow sits at 50, and fresh powder takes it up from there.
                    </p>
                    <dl className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
                        {FACTORS.map((f) => (
                            <div key={f.title} className="border-t-4 border-dotted border-ink/20 pt-4">
                                <dt className="font-display text-xl">{f.title}</dt>
                                <dd className="mt-2 leading-relaxed text-ink/75">{f.body}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                {ahead.length > 0 && (
                    <section className="mt-20">
                        <h2 className="font-display text-3xl sm:text-4xl">How close the forecast gets</h2>
                        <p className="mt-2 max-w-xl font-semibold text-ink/70">
                            The average gap between a day&rsquo;s forecast score and the score its real weather gave.
                        </p>
                        <dl className="mt-10 grid grid-cols-2 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
                            {ahead.map((a) => (
                                <div key={a.lead_days} className="border-l-4 border-dotted border-ink/15 pl-4">
                                    <dt className="text-sm font-bold text-ink/60">{a.lead_days === 1 ? "1 day" : `${a.lead_days} days`} ahead</dt>
                                    <dd className="mt-1 font-display text-2xl">±{fmt(a.mean_error)}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                )}
            </main>

            <footer className="border-t border-ink/10 py-8 text-center text-sm font-semibold text-ink/60">
                Forecasts from Open-Meteo, refreshed every night.
            </footer>
        </>
    );
}
