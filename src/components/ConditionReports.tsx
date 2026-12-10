"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CONDITIONS, PASSWORD_MAX, PASSWORD_MIN, USERNAME_PATTERN, USER_SCORES, type Condition } from "@/lib/validation";

type User = { id: number; username: string };
type Report = { id: number; condition: Condition; user_score: number | null; created_at: string; username: string };

const CONDITION_LABEL: Record<Condition, string> = {
    powder: "❄️ Powder",
    packed: "🧱 Packed",
    groomed: "〰️ Groomed",
    icy: "🧊 Icy",
    slushy: "💧 Slushy",
};

/** Calls one of our `{ success, data, message }` routes and throws its message on failure. */
async function send<T>(url: string, method = "GET", body?: unknown): Promise<T> {
    const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!json?.success) throw new Error(json?.message ?? "Something went wrong. Try again.");
    return json.data;
}

/** Form submit handler with busy and error state. */
function useSubmit(action: (form: FormData) => Promise<void>) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setBusy(true);
        setError(null);
        try {
            await action(form);
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    }
    return { onSubmit, busy, error };
}

function ago(iso: string) {
    const minutes = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
    if (minutes < 60) return `${minutes}m ago`;
    if (minutes < 1440) return `${Math.round(minutes / 60)}h ago`;
    return `${Math.round(minutes / 1440)}d ago`;
}

const field = "mt-1 w-full rounded-2xl border-2 border-ink/15 bg-white px-4 py-3 font-semibold focus:border-ink";
const primary = "w-full rounded-full bg-sun px-6 py-3 font-extrabold text-ink shadow-[0_4px_0_#D9A21F] hover:brightness-105 disabled:opacity-60";

function Choice({ name, value, required, children }: { name: string; value: string; required?: boolean; children: ReactNode }) {
    return (
        <label className="cursor-pointer">
            <input type="radio" name={name} value={value} required={required} className="peer sr-only" />
            <span className="block rounded-full bg-snow px-4 py-2 font-extrabold shadow-[0_3px_0_#DCE4F0] peer-checked:bg-ink peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-sun">
                {children}
            </span>
        </label>
    );
}

function AuthForm({ onDone }: { onDone: (user: User) => void }) {
    const [mode, setMode] = useState<"login" | "signup">("login");
    const signup = mode === "signup";
    const submitLabel = signup ? "Sign up" : "Log in";
    const { onSubmit, busy, error } = useSubmit(async (form) => {
        const credentials = { username: form.get("username"), password: form.get("password") };
        onDone(await send<User>(signup ? "/api/users" : "/api/session", "POST", credentials));
    });

    return (
        <form onSubmit={onSubmit} className="space-y-4">
            <h2 className="font-display text-3xl">{signup ? "Make an account" : "Log in to report"}</h2>
            <label className="block font-bold">
                Username
                <input
                    name="username"
                    required
                    pattern={USERNAME_PATTERN}
                    title="3 to 24 lowercase letters, numbers or underscores"
                    autoComplete="username"
                    autoCapitalize="none"
                    onInput={(e) => (e.currentTarget.value = e.currentTarget.value.toLowerCase())}
                    className={field}
                />
            </label>
            <label className="block font-bold">
                Password
                <input
                    name="password"
                    type="password"
                    required
                    minLength={PASSWORD_MIN}
                    maxLength={PASSWORD_MAX}
                    autoComplete={signup ? "new-password" : "current-password"}
                    className={field}
                />
                {signup && <span className="mt-1 block text-sm text-ink/60">At least {PASSWORD_MIN} characters. Any characters work.</span>}
            </label>
            {error && <p role="alert" className="font-bold text-signal">{error}</p>}
            <button disabled={busy} className={primary}>{busy ? "One sec…" : submitLabel}</button>
            <p className="text-center font-semibold text-ink/70">
                {signup ? "Already have an account? " : "New here? "}
                <button type="button" onClick={() => setMode(signup ? "login" : "signup")} className="font-extrabold text-ink underline underline-offset-4">
                    {signup ? "Log in" : "Sign up"}
                </button>
            </p>
        </form>
    );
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
            {error && <p role="alert" className="font-bold text-signal">{error}</p>}
            <button disabled={busy} className={primary}>{busy ? "Posting…" : "Post report"}</button>
        </form>
    );
}

/** Rider-submitted snow reports for a hill, with sign up, log in and a report form. */
export default function ConditionReports({ hillId }: { hillId: number }) {
    const [user, setUser] = useState<User | null>(null);
    const [reports, setReports] = useState<Report[]>([]);
    const dialog = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        send<User | null>("/api/session").then(setUser).catch(() => {});
        send<Report[]>(`/api/hills/${hillId}/reports`).then(setReports).catch(() => {});
    }, [hillId]);

    function addReport(report: Report) {
        setReports((rs) => [report, ...rs]);
        dialog.current?.close();
    }

    function logOut() {
        send("/api/session", "DELETE").then(() => setUser(null)).catch(() => {});
    }

    return (
        <section className="mt-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h2 className="font-display text-3xl sm:text-4xl">How&rsquo;s it actually skiing?</h2>
                    <p className="mt-1 font-semibold text-ink/70">Reports from riders over the last 3 days.</p>
                </div>
                <div className="flex items-center gap-4">
                    {user && (
                        <button onClick={logOut} className="text-sm font-bold text-ink/70 underline underline-offset-4 hover:text-ink">
                            Log out @{user.username}
                        </button>
                    )}
                    <button onClick={() => dialog.current?.showModal()} className="rounded-full bg-sun px-6 py-3 font-extrabold text-ink shadow-[0_4px_0_#D9A21F] hover:brightness-105">
                        {user ? "Report conditions" : "Sign up or log in to report"}
                    </button>
                </div>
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
                {user ? <ReportForm hillId={hillId} onDone={addReport} /> : <AuthForm onDone={setUser} />}
            </dialog>
        </section>
    );
}
