"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import WeatherSky from "@/components/WeatherSky";
import ScoreSticker from "@/components/ScoreSticker";
import HillForecastCharts from "@/components/HillForecastCharts";
import ConditionReports from "@/components/ConditionReports";
import HillMemberPanel from "@/components/HillMemberPanel";
import { useApi } from "@/lib/useApi";
import { useMember } from "@/lib/useMember";
import { type HillDetail, baseDepth, baseSource, betterThan, currentSlot, fmt, isOpenNow, nextHours, weatherFrom, weatherWord } from "@/lib/hills";

const RANGES = [1, 3, 7] as const;

export default function HillDetailPage() {
    const { id } = useParams<{ id: string }>();
    const { data: hill, error, loading } = useApi<HillDetail>(id ? `/api/hills/${id}` : null);
    const { member, refresh } = useMember();
    const [days, setDays] = useState<(typeof RANGES)[number]>(1);

    const upcoming = useMemo(() => (hill ? nextHours(hill.hourly, days) : []), [hill, days]);

    const now = hill ? currentSlot(hill.hourly) : null;
    const weather = weatherFrom(now?.snowfall ?? null, now?.rain ?? null);
    const open = !hill ? null : hill.closed ? false : isOpenNow(hill.open_time, hill.close_time);

    if (error || (!loading && !hill)) {
        return (
            <main className="mx-auto max-w-xl px-6 py-32 text-center">
                <p className="font-display text-3xl">We couldn&rsquo;t find that hill</p>
                <p className="mt-3 font-semibold text-ink/70">{error ?? "It may have been removed."}</p>
                <Link href="/hills" className="mt-6 inline-block font-extrabold underline underline-offset-4">Back to all hills</Link>
            </main>
        );
    }

    const stats = hill && [
        ["Peak score", fmt(hill.max_powder_score)],
        [hill.base ? `Base, ${baseSource(hill.base)}` : "Base", baseDepth(hill.base)],
        ["New snow", fmt(hill.daily_snowfall, " cm", 1)],
        ["Rain", fmt(hill.daily_rain, " mm", 1)],
        ["Low", fmt(hill.min_temp, "°C", 1)],
        ["High", fmt(hill.max_temp, "°C", 1)],
        ["Max wind", fmt(hill.max_wind, " km/h")],
        ["Lift risk", hill.lift_risk ?? "--"],
    ];

    return (
        <>
            <WeatherSky weather={weather} wind={now?.wind_speed_10m} orb="beside-score">
                <header className="mx-auto flex max-w-6xl flex-col gap-8 px-6 pt-6 pb-[clamp(7rem,20vw,16rem)] md:flex-row md:items-end md:justify-between">
                    <div className="max-w-2xl">
                        <p className="font-bold opacity-80">{hill?.location ?? "Ontario"}</p>
                        <h1 className="font-display text-[clamp(2.75rem,8vw,6rem)] leading-[0.95]">
                            {hill?.name ?? "Loading…"}
                        </h1>
                        {now && (
                            <p className="mt-4 text-lg font-bold">
                                Right now it&rsquo;s {weatherWord[weather]}, {fmt(now.temperature_2m, "°C")}, wind {fmt(now.wind_speed_10m, " km/h")}.
                            </p>
                        )}
                    </div>
                    {hill && <ScoreSticker score={hill.avg_powder_score} />}
                </header>
            </WeatherSky>

            {hill && stats && (
                <main className="mx-auto max-w-6xl px-6 pb-20">
                    <section className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
                        <p className="max-w-2xl text-lg leading-relaxed text-ink/80">
                            {hill.description ?? "No description for this hill yet."}
                            {!!hill.better_than_percent && (
                                <strong className="mt-3 block text-pine">{betterThan(hill.better_than_percent)}.</strong>
                            )}
                        </p>
                        <p className="shrink-0 rounded-full bg-white px-5 py-3 font-extrabold shadow-[0_4px_0_#DCE4F0]">
                            <span className={open ? "text-pine" : "text-signal"}>● {open === null ? "Hours unknown" : hill.closed ? "Not running" : open ? "Open now" : "Closed now"}</span>
                            {hill.open_time && hill.close_time && <span className="text-ink/70">, {hill.open_time} to {hill.close_time}</span>}
                        </p>
                    </section>

                    <dl className="mt-12 grid grid-cols-2 gap-y-8 sm:grid-cols-4">
                        {stats.map(([label, value]) => (
                            <div key={label} className="border-l-4 border-dotted border-ink/15 pl-4">
                                <dt className="text-sm font-bold text-ink/60">{label}</dt>
                                <dd className="mt-1 font-display text-2xl">{value}</dd>
                            </div>
                        ))}
                    </dl>

                    <HillMemberPanel hillId={hill.id} member={member} />
                    <ConditionReports hillId={hill.id} member={member} onSignIn={refresh} />
                </main>
            )}

            {hill && (
                <section className="bg-ink pt-16 pb-20 text-white">
                    <div className="mx-auto max-w-6xl px-6">
                        <div className="flex flex-wrap items-end justify-between gap-4">
                            <h2 className="font-display text-3xl sm:text-4xl">The next few days</h2>
                            <div className="flex gap-2" role="group" aria-label="Forecast range">
                                {RANGES.map((d) => (
                                    <button
                                        key={d}
                                        onClick={() => setDays(d)}
                                        aria-pressed={days === d}
                                        className={`rounded-full px-5 py-2 font-extrabold transition-colors ${days === d ? "bg-sun text-ink" : "bg-white/10 hover:bg-white/20"}`}
                                    >
                                        {d === 1 ? "24 hours" : `${d} days`}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <HillForecastCharts hourly={upcoming} />
                    </div>
                </section>
            )}
        </>
    );
}
