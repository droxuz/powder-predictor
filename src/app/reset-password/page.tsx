"use client";

import { useState } from "react";
import Link from "next/link";
import { FormError, field, primary, textButton, useSubmit } from "@/components/form";
import SiteNav from "@/components/SiteNav";
import { authPost } from "@/lib/send";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/validation";

export default function ResetPasswordPage() {
    const [done, setDone] = useState(false);
    const { onSubmit, busy, error } = useSubmit(async (form) => {
        const token = new URLSearchParams(window.location.search).get("token");
        await authPost("reset-password", { token, newPassword: form.get("password") });
        setDone(true);
    });

    return (
        <>
            <SiteNav />
            <main className="mx-auto max-w-md space-y-4 px-6 py-16">
                <h1 className="font-display text-4xl">{done ? "Password changed" : "Choose a new password"}</h1>
                {done ? (
                    <Link href="/account" className={textButton}>Log in</Link>
                ) : (
                    <form onSubmit={onSubmit} className="space-y-4">
                        <label className="block font-bold">
                            New password
                            <input name="password" type="password" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" className={field} />
                            <span className="mt-1 block text-sm text-ink/60">At least {PASSWORD_MIN} characters. This signs you out everywhere else.</span>
                        </label>
                        <FormError error={error} />
                        <button disabled={busy} className={primary}>{busy ? "One sec…" : "Save password"}</button>
                    </form>
                )}
            </main>
        </>
    );
}
