"use client";

import { useEffect, useState } from "react";
import { Choice, FormError, field, primary, textButton, useSubmit } from "@/components/form";
import { type Member, send } from "@/lib/send";
import { torontoDay } from "@/lib/toronto";
import { RATINGS } from "@/lib/validation";

export type SavedHill = { hill_id: number; alert_threshold: number | null };

const ALERTS = [50, 60, 70, 80, 90];

function SaveHill({ hillId }: { hillId: number }) {
    const [saved, setSaved] = useState<SavedHill | null | undefined>(undefined);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        send<SavedHill[]>("/api/me/hills").then((all) => setSaved(all.find((s) => s.hill_id === hillId) ?? null), setError);
    }, [hillId]);

    const save = (threshold: number | null) => {
        setError(null);
        send<SavedHill>(`/api/me/hills/${hillId}`, "PUT", { alert_threshold: threshold }).then(setSaved, setError);
    };
    const remove = () => {
        setError(null);
        send(`/api/me/hills/${hillId}`, "DELETE").then(() => setSaved(null), setError);
    };

    return (
        <div>
            <h3 className="font-display text-2xl">{saved ? "On your list" : "Keep an eye on it"}</h3>
            {saved ? (
                <>
                    <label className="mt-3 block font-bold">
                        Flag it on my account when the day scores
                        <select
                            value={saved.alert_threshold ?? ""}
                            onChange={(e) => save(e.target.value ? Number(e.target.value) : null)}
                            className={field}
                        >
                            <option value="">Never</option>
                            {ALERTS.map((n) => <option key={n} value={n}>{n} or more</option>)}
                        </select>
                    </label>
                    <button onClick={remove} className={`mt-4 ${textButton}`}>Remove from my list</button>
                </>
            ) : (
                <button disabled={saved === undefined} onClick={() => save(null)} className={`mt-3 ${primary}`}>Save this hill</button>
            )}
            <FormError error={error} />
        </div>
    );
}

function RateDay({ hillId }: { hillId: number }) {
    const [done, setDone] = useState(false);
    const today = torontoDay();
    const { onSubmit, busy, error } = useSubmit(async (form) => {
        await send("/api/me/ratings", "PUT", { hill_id: hillId, day: form.get("day"), rating: Number(form.get("rating")) });
        setDone(true);
    });

    return (
        <form onSubmit={onSubmit} onChange={() => setDone(false)}>
            <h3 className="font-display text-2xl">Rate a day here</h3>
            <label className="mt-3 block font-bold">
                Day
                <input name="day" type="date" required defaultValue={today} max={today} className={field} />
            </label>
            <fieldset className="mt-3">
                <legend className="font-bold">1 is poor, 5 is the best day of the year</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                    {RATINGS.map((n) => <Choice key={n} name="rating" value={String(n)} required>{n}</Choice>)}
                </div>
            </fieldset>
            <button disabled={busy} className={`mt-4 ${primary}`}>{busy ? "Saving…" : done ? "Saved, thanks" : "Save rating"}</button>
            <FormError error={error} />
        </form>
    );
}

/** Save, alert and rating controls for one hill. Shows nothing to visitors who are not signed in. */
export default function HillMemberPanel({ hillId, member }: { hillId: number; member: Member | null | undefined }) {
    if (!member) return null;
    return (
        <section className="mt-16 grid gap-10 rounded-[2rem] bg-white p-8 shadow-[0_10px_0_#DCE4F0] md:grid-cols-2">
            <SaveHill hillId={hillId} />
            <RateDay hillId={hillId} />
        </section>
    );
}
