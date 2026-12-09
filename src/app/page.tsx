"use client";

import Link from "next/link";
import WeatherSky from "@/components/WeatherSky";
import SiteNav from "@/components/SiteNav";
import ScoreSticker from "@/components/ScoreSticker";
import { useApi } from "@/lib/useApi";
import { type HillOverview, fmt, weatherFrom, weatherIcon } from "@/lib/hills";

const FACTORS = [
    { title: "Fresh snow", body: "New snowfall in the last hour pushes the score up, more if it's cold enough to stay light." },
    { title: "Cold air", body: "Between −3 and −15 °C is the sweet spot. Above freezing, snow turns heavy and wet." },
    { title: "No rain", body: "Rain, and freezing rain most of all, takes the biggest bite out of the score." },
    { title: "Calm wind", body: "Strong gusts strip snow off the runs and can close the lifts." },
];

export default function Home() {
    const { data: hills } = useApi<HillOverview[]>("/api/hills");
    const pick = hills?.[0];
    const weather = pick ? weatherFrom(pick.daily_snowfall, pick.daily_rain) : "snow";

    return (
        <>
            <WeatherSky weather={weather} wind={pick?.max_wind}>
                <SiteNav />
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
                            <p className="mt-3 font-extrabold text-[#2A7BC0] underline underline-offset-4">Open the forecast</p>
                        </div>
                    </Link>
                )}

                <section className="mt-20">
                    <h2 className="font-display text-3xl sm:text-4xl">What goes into the score</h2>
                    <p className="mt-2 max-w-xl font-semibold text-ink/70">
                        Each hour gets a number from 0 to 100. No snow base on the ground means a 0, whatever the sky is doing.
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
            </main>

            <footer className="border-t border-ink/10 py-8 text-center text-sm font-semibold text-ink/60">
                Forecasts from Open-Meteo, refreshed through the day.
            </footer>
        </>
    );
}
