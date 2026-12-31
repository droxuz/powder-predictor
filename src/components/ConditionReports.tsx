"use client";

import { useEffect, useRef, useState } from "react";
import AuthForm from "@/components/AuthForm";
import { Choice, FormError, primary, useSubmit } from "@/components/form";
import { type Member, send } from "@/lib/send";
import { CONDITIONS, USER_SCORES, type Condition } from "@/lib/validation";

type Report = { id: number; condition: Condition; user_score: number | null; created_at: string; username: string };

const CONDITION_LABEL: Record<Condition, string> = {
    powder: "❄️ Powder",
    packed: "🧱 Packed",
    groomed: "〰️ Groomed",
    icy: "🧊 Icy",
    slushy: "💧 Slushy",
};

function ago(iso: string) {
    const minutes = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
    if (minutes < 60) return `${minutes}m ago`;
    if (minutes < 1440) return `${Math.round(minutes / 60)}h ago`;
    return `${Math.round(minutes / 1440)}d ago`;
}

function ReportForm({ hillId, onDone }: { hillId: number; onDone: (report: Report) => void }) {
    const { onSubmit, busy, error } = useSubmit(async (form) => {
        const score = form.get("user_score");
        onDone(await send<Report>(`/api/hills/${hillId}/reports`, "POST", {
            condition: form.get("condition"),
            user_score: score ? Number(score) : null,
        }));
    });

    return (
        <form onSubmit={onSubmit} className="space-y-8">
            <h2 className="font-display text-3xl">How&rsquo;s the snow?</h2>
            <fieldset>
                <legend className="font-bold">Conditions right now</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                    {CONDITIONS.map((c) => <Choice key={c} name="condition" value={c} required>{CONDITION_LABEL[c]}</Choice>)}
                </div>
            </fieldset>
            <fieldset>
                <legend className="font-bold">What would you score it? <span className="font-semibold text-ink/60">(optional)</span></legend>
                <div className="mt-2 flex flex-wrap gap-2">
                    {USER_SCORES.map((n) => <Choice key={n} name="user_score" value={String(n)}>{n}</Choice>)}
                </div>
            </fieldset>
            <FormError error={error} />
            <button disabled={busy} className={primary}>{busy ? "Posting…" : "Post report"}</button>
        </form>
    );
}

/** Rider-submitted snow reports for a hill, with a report form for members. */
export default function ConditionReports({ hillId, member, onSignIn }: {
    hillId: number; member: Member | null | undefined; onSignIn: () => void;
}) {
    const [reports, setReports] = useState<Report[]>([]);
    const dialog = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        send<Report[]>(`/api/hills/${hillId}/reports`).then(setReports).catch(() => {});
    }, [hillId]);

    function addReport(report: Report) {
        setReports((rs) => [report, ...rs]);
        dialog.current?.close();
    }

    return (
        <section className="mt-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h2 className="font-display text-3xl sm:text-4xl">How&rsquo;s it actually skiing?</h2>
                    <p className="mt-1 font-semibold text-ink/70">Reports from riders over the last 3 days.</p>
                </div>
                <button onClick={() => dialog.current?.showModal()} className="rounded-full bg-sun px-6 py-3 font-extrabold text-ink shadow-[0_4px_0_#D9A21F] hover:brightness-105">
                    {member ? "Report conditions" : "Sign up or log in to report"}
                </button>
            </div>

            {reports.length > 0 ? (
                <ul className="mt-6 flex flex-wrap gap-3">
                    {reports.map((r) => (
                        <li key={r.id} className="rounded-2xl bg-white px-4 py-3 shadow-[0_4px_0_#DCE4F0]">
                            <p className="font-display text-lg">{CONDITION_LABEL[r.condition]}</p>
                            <p className="text-sm font-semibold text-ink/60">
                                @{r.username} · {ago(r.created_at)}
                                {r.user_score !== null && ` · rated ${r.user_score}/10`}
                            </p>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-6 font-semibold text-ink/60">No reports yet. Been out today? Be the first.</p>
            )}

            <dialog ref={dialog} className="m-auto w-[min(90vw,34rem)] rounded-3xl bg-white p-8 text-ink shadow-[0_8px_0_rgba(27,42,74,0.18)] backdrop:bg-ink/60">
                <button onClick={() => dialog.current?.close()} aria-label="Close" className="absolute top-4 right-5 text-2xl font-bold text-ink/50 hover:text-ink">×</button>
                {member ? <ReportForm hillId={hillId} onDone={addReport} /> : <AuthForm onDone={onSignIn} />}
            </dialog>
        </section>
    );
}
