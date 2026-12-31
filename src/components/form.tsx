"use client";

import { useState, type FormEvent, type ReactNode } from "react";

export const field = "mt-1 w-full rounded-2xl border-2 border-ink/15 bg-white px-4 py-3 font-semibold focus:border-ink";
export const primary = "w-full rounded-full bg-sun px-6 py-3 font-extrabold text-ink shadow-[0_4px_0_#D9A21F] hover:brightness-105 disabled:opacity-60";
export const textButton = "font-extrabold text-ink underline underline-offset-4";

/** Form submit handler with busy and error state. */
export function useSubmit(action: (form: FormData) => Promise<void>) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setBusy(true);
        setError(null);
        try {
            await action(form);
        } catch (err) {
            setError(err as Error);
        } finally {
            setBusy(false);
        }
    }
    return { onSubmit, busy, error };
}

export const FormError = ({ error }: { error: Error | null }) =>
    error && <p role="alert" className="font-bold text-signal">{error.message}</p>;

export function Choice({ name, value, required, defaultChecked, children }: {
    name: string; value: string; required?: boolean; defaultChecked?: boolean; children: ReactNode;
}) {
    return (
        <label className="cursor-pointer">
            <input type="radio" name={name} value={value} required={required} defaultChecked={defaultChecked} className="peer sr-only" />
            <span className="block rounded-full bg-snow px-4 py-2 font-extrabold shadow-[0_3px_0_#DCE4F0] peer-checked:bg-ink peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-sun">
                {children}
            </span>
        </label>
    );
}
