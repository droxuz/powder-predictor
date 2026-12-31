"use client";

import { useState } from "react";
import Link from "next/link";
import NewPasswordField from "@/components/NewPasswordField";
import { FormError, primary, textButton, useSubmit } from "@/components/form";
import SiteNav from "@/components/SiteNav";
import { authPost } from "@/lib/send";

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
                        <NewPasswordField label="New password" />
                        <p className="text-sm font-semibold text-ink/60">Saving it signs you out everywhere else.</p>
                        <FormError error={error} />
                        <button disabled={busy} className={primary}>{busy ? "One sec…" : "Save password"}</button>
                    </form>
                )}
            </main>
        </>
    );
}
