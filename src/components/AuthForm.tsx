"use client";

import { useState } from "react";
import { FormError, field, primary, textButton, useSubmit } from "@/components/form";
import { RequestError, authPost } from "@/lib/send";
import { NAME_ERROR, NAME_PATTERN, PASSWORD_MAX, PASSWORD_MIN } from "@/lib/validation";

type Mode = "login" | "signup" | "forgot";

const COPY: Record<Mode, { title: string; submit: string }> = {
    login: { title: "Log in", submit: "Log in" },
    signup: { title: "Make an account", submit: "Sign up" },
    forgot: { title: "Reset your password", submit: "Email me a link" },
};

/** Log in, sign up, or ask for a password reset. `onDone` runs once the member is signed in. */
export default function AuthForm({ onDone }: { onDone: () => void }) {
    const [mode, setMode] = useState<Mode>("login");
    const [email, setEmail] = useState("");
    const [notice, setNotice] = useState<string | null>(null);

    const { onSubmit, busy, error } = useSubmit(async (form) => {
        const password = form.get("password");
        if (mode === "login") {
            await authPost("sign-in/email", { email, password });
            onDone();
        } else if (mode === "signup") {
            await authPost("sign-up/email", { name: form.get("name"), email, password, callbackURL: "/account" });
            setNotice(`Check ${email} for a link to confirm your address.`);
        } else {
            await authPost("request-password-reset", { email });
            setNotice(`If ${email} has an account, a reset link is on its way.`);
        }
    });
    const resend = useSubmit(async () => {
        await authPost("send-verification-email", { email, callbackURL: "/account" });
        setNotice(`If ${email} still needs confirming, a new link is on its way.`);
    });
    const unverified = error instanceof RequestError && error.code === "EMAIL_NOT_VERIFIED";

    function switchTo(next: Mode) {
        setMode(next);
        setNotice(null);
    }

    if (notice) {
        return (
            <div className="space-y-4">
                <h2 className="font-display text-3xl">Check your email</h2>
                <p role="status" className="font-semibold text-ink/80">{notice}</p>
                <button type="button" onClick={() => switchTo("login")} className={textButton}>Back to log in</button>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <h2 className="font-display text-3xl">{COPY[mode].title}</h2>
            <form onSubmit={onSubmit} className="space-y-4">
                {mode === "signup" && (
                    <label className="block font-bold">
                        Username
                        <input
                            name="name"
                            required
                            pattern={NAME_PATTERN}
                            title={NAME_ERROR}
                            autoComplete="username"
                            autoCapitalize="none"
                            onInput={(e) => (e.currentTarget.value = e.currentTarget.value.toLowerCase())}
                            className={field}
                        />
                        <span className="mt-1 block text-sm text-ink/60">Shown beside your reports.</span>
                    </label>
                )}
                <label className="block font-bold">
                    Email
                    <input name="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
                </label>
                {mode !== "forgot" && (
                    <label className="block font-bold">
                        Password
                        <input
                            name="password"
                            type="password"
                            required
                            minLength={PASSWORD_MIN}
                            maxLength={PASSWORD_MAX}
                            autoComplete={mode === "signup" ? "new-password" : "current-password"}
                            className={field}
                        />
                        {mode === "signup" && <span className="mt-1 block text-sm text-ink/60">At least {PASSWORD_MIN} characters. Any characters work.</span>}
                    </label>
                )}
                <FormError error={unverified ? new Error("Confirm your email first. The link is in your inbox.") : error} />
                <button disabled={busy} className={primary}>{busy ? "One sec…" : COPY[mode].submit}</button>
            </form>
            {unverified && (
                <form onSubmit={resend.onSubmit} className="text-center">
                    <button disabled={resend.busy} className={textButton}>Send the confirmation link again</button>
                    <FormError error={resend.error} />
                </form>
            )}
            <p className="flex flex-wrap justify-center gap-x-6 gap-y-2 font-semibold">
                {mode !== "login" && <button type="button" onClick={() => switchTo("login")} className={textButton}>Log in</button>}
                {mode !== "signup" && <button type="button" onClick={() => switchTo("signup")} className={textButton}>Sign up</button>}
                {mode === "login" && <button type="button" onClick={() => switchTo("forgot")} className={textButton}>Forgot password?</button>}
            </p>
        </div>
    );
}
