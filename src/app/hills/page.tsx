"use client";

import Link from "next/link";
import WeatherSky from "@/components/WeatherSky";
import ScoreSticker from "@/components/ScoreSticker";
import { useApi } from "@/lib/useApi";
import { type HillOverview, baseDepth, baseSource, fmt, isOpenNow, tier, weatherFrom, weatherIcon } from "@/lib/hills";

export default function HillsPage() {
    const { data: hills, error, loading } = useApi<HillOverview[]>("/api/hills");

    const snow = hills?.reduce((s, h) => s + (h.daily_snowfall ?? 0), 0) ?? 0;
    const rain = hills?.reduce((s, h) => s + (h.daily_rain ?? 0), 0) ?? 0;
    const wind = hills?.length ? Math.max(...hills.map((h) => h.max_wind ?? 0)) : 0;

    return (
        <>
            <WeatherSky weather={weatherFrom(snow, rain)} wind={wind}>
                <header className="mx-auto max-w-6xl px-6 pt-6 pb-[clamp(6rem,18vw,15rem)]">
                    <h1 className="font-display text-[clamp(2.75rem,7vw,5.5rem)] leading-none">Today on the hills</h1>
                    <p className="mt-4 max-w-lg text-lg font-semibold opacity-90">
                        {hills
                            ? `${hills.length} Ontario hills, ranked by today's best powder score, open hills first. ${snow > 0 ? `${snow.toFixed(0)} cm of new snow between them.` : "No new snow yet today."}`
                            : "Checking the forecast for every hill."}
                    </p>
                </header>
            </WeatherSky>

            <main className="mx-auto max-w-6xl px-6 pb-20">
                {error && (
                    <p className="rounded-2xl bg-signal/10 p-6 font-bold text-signal">
                        Couldn&rsquo;t load the hills: {error}. Refresh the page to try again.
                    </p>
                )}

                <ol className="divide-y-4 divide-dotted divide-ink/10">
                    {loading &&
                        [0, 1, 2, 3].map((i) => <li key={i} className="h-28 animate-pulse rounded-3xl bg-ink/5 my-3" />)}

                    {hills?.map((h, i) => {
                        const weather = weatherFrom(h.daily_snowfall, h.daily_rain);
                        const open = h.closed ? false : isOpenNow(h.open_time, h.close_time);
                        return (
                            <li key={h.id}>
                                <Link
                                    href={`/hills/${h.id}`}
                                    className="grid grid-cols-[2rem_1fr_auto] items-center gap-4 rounded-3xl px-2 py-6 transition-colors hover:bg-white sm:grid-cols-[3rem_1fr_auto_auto] sm:px-4"
                                >
                                    <span className="font-display text-2xl text-ink/30">{i + 1}</span>

                                    <div className="min-w-0">
                                        <p className="font-display text-2xl leading-tight sm:text-3xl">
                                            {h.name} <span aria-label={weather}>{weatherIcon[weather]}</span>
                                        </p>
                                        <p className="mt-1 font-semibold text-ink/60">
                                            {h.location ?? "Ontario"}
                                            {open !== null && (
                                                <span className={`ml-3 font-bold ${open ? "text-pine" : "text-signal"}`}>
                                                    ● {h.closed ? "Not running" : open ? `Open until ${h.close_time}` : `Opens ${h.open_time}`}
                                                </span>
                                            )}
                                        </p>
                                    </div>

                                    <dl className="col-span-3 row-start-2 flex flex-wrap gap-x-6 gap-y-1 pl-12 text-sm font-semibold text-ink/70 sm:col-span-1 sm:row-start-auto sm:max-w-72 sm:justify-end sm:pl-0 sm:text-right lg:max-w-md">
                                        <div><dt className="inline">Snow </dt><dd className="inline font-extrabold text-ink">{fmt(h.daily_snowfall, " cm", 1)}</dd></div>
                                        <div><dt className="inline">Temp </dt><dd className="inline font-extrabold text-ink">{fmt(h.min_temp)} to {fmt(h.max_temp, "°C")}</dd></div>
                                        {h.base && (
                                            <div>
                                                <dt className="inline">Base </dt>
                                                <dd className="inline"><span className="font-extrabold text-ink">{baseDepth(h.base)}</span>, {baseSource(h.base)}</dd>
                                            </div>
                                        )}
                                        <div><dt className="inline">Lift risk </dt><dd className="inline font-extrabold text-ink">{h.lift_risk ?? "--"}</dd></div>
                                        {h.best_window && <div><dt className="inline">Best </dt><dd className="inline font-extrabold text-ink">{h.best_window}</dd></div>}
                                    </dl>

                                    <div className="col-start-3 row-start-1 flex items-center gap-3 sm:col-start-auto sm:row-start-auto">
                                        <span className="hidden font-extrabold md:inline">{tier(h.max_powder_score).label}</span>
                                        <ScoreSticker score={h.max_powder_score} small />
                                    </div>
                                </Link>
                            </li>
                        );
                    })}
                </ol>
            </main>
        </>
    );
}
