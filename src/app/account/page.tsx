"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthForm from "@/components/AuthForm";
import type { SavedHill } from "@/components/HillMemberPanel";
import ScoreSticker from "@/components/ScoreSticker";
import WeatherSky from "@/components/WeatherSky";
import { FormError, field, textButton, useSubmit } from "@/components/form";
import type { HillOverview } from "@/lib/hills";
import { authPost } from "@/lib/send";
import { useApi } from "@/lib/useApi";
import { useMember } from "@/lib/useMember";

type Rating = { hill_id: number; hill: string; day: string; rating: number };

function SavedHills() {
    const { data: hills } = useApi<HillOverview[]>("/api/hills");
    const { data: saved, error } = useApi<SavedHill[]>("/api/me/hills");

    if (error) return <p className="mt-4 font-bold text-signal">{error}</p>;
    if (saved?.length === 0) {
        return <p className="mt-4 font-semibold text-ink/70">None yet. Open <Link href="/hills" className={textButton}>a hill</Link> and save it.</p>;
    }
    return (
        <ul className="mt-4 divide-y-4 divide-dotted divide-ink/10">
            {saved?.map((s) => {
                const hill = hills?.find((h) => h.id === s.hill_id);
                if (!hill) return null;
                const flagged = s.alert_threshold !== null && !hill.closed && (hill.avg_powder_score ?? 0) >= s.alert_threshold;
                return (
                    <li key={s.hill_id}>
                        <Link href={`/hills/${hill.id}`} className="flex items-center justify-between gap-4 rounded-3xl px-2 py-5 hover:bg-white">
                            <span>
                                <span className="block font-display text-2xl">{hill.name}</span>
                                <span className={`font-bold ${flagged ? "text-pine" : "text-ink/60"}`}>
                                    {s.alert_threshold === null ? "No alert set" : flagged ? `Past your mark of ${s.alert_threshold} today` : `Flags at ${s.alert_threshold}`}
                                </span>
                            </span>
                            <ScoreSticker score={hill.avg_powder_score} small />
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

function Ratings() {
    const { data: ratings } = useApi<Rating[]>("/api/me/ratings");
    if (!ratings?.length) return <p className="mt-4 font-semibold text-ink/70">Rate a day from any hill&rsquo;s page.</p>;
    return (
        <ul className="mt-4 space-y-2 font-semibold">
            {ratings.map((r) => <li key={`${r.hill_id}/${r.day}`}>{r.day}, {r.hill}: <strong>{r.rating} of 5</strong></li>)}
        </ul>
    );
}

function DeleteAccount({ onDone }: { onDone: () => void }) {
    const { onSubmit, busy, error } = useSubmit(async (form) => {
        await authPost("delete-user", { password: form.get("password") });
        onDone();
    });
    return (
        <details className="mt-6">
            <summary className="cursor-pointer font-bold text-signal">Delete my account</summary>
            <form onSubmit={onSubmit} className="mt-4 max-w-sm space-y-4">
                <p className="font-semibold text-ink/80">This removes your saved hills, ratings and reports. It can&rsquo;t be undone.</p>
                <label className="block font-bold">
                    Password
                    <input name="password" type="password" required autoComplete="current-password" className={field} />
                </label>
                <FormError error={error} />
                <button disabled={busy} className="w-full rounded-full bg-signal px-6 py-3 font-extrabold text-white disabled:opacity-60">
                    {busy ? "Deleting…" : "Delete my account for good"}
                </button>
            </form>
        </details>
    );
}

export default function AccountPage() {
    const { member, refresh } = useMember();
    const [linkFailed, setLinkFailed] = useState(false);

    // Better Auth sends a used or expired confirmation link back here with ?error=.
    useEffect(() => {
        const failed = new URLSearchParams(window.location.search).has("error");
        queueMicrotask(() => setLinkFailed(failed));
    }, []);

    return (
        <>
            <WeatherSky weather="snow">
                <header className="mx-auto max-w-6xl px-6 pt-6 pb-[clamp(6rem,18vw,15rem)]">
                    <h1 className="font-display text-[clamp(2.75rem,7vw,5.5rem)] leading-none">{member ? `Hi, ${member.name}` : "Your account"}</h1>
                </header>
            </WeatherSky>
            <main className="mx-auto max-w-6xl px-6 pb-20">
                {member === null && (
                    <div className="max-w-md">
                        {linkFailed && <p role="alert" className="mb-6 font-bold text-signal">That link has expired. Log in to get a new one.</p>}
                        <AuthForm onDone={refresh} />
                    </div>
                )}
                {member && (
                    <div className="grid gap-16 md:grid-cols-2">
                        <section>
                            <h2 className="font-display text-3xl">Saved hills</h2>
                            <SavedHills />
                        </section>
                        <section>
                            <h2 className="font-display text-3xl">Your ratings</h2>
                            <Ratings />
                        </section>
                        <section>
                            <h2 className="font-display text-3xl">Account</h2>
                            <p className="mt-4 font-semibold text-ink/70">Signed in as {member.email}</p>
                            <button onClick={() => void authPost("sign-out").finally(refresh)} className={`mt-4 ${textButton}`}>Sign out</button>
                            <DeleteAccount onDone={refresh} />
                        </section>
                    </div>
                )}
            </main>
        </>
    );
}
