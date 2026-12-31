import { EMAIL_ENABLED } from "@/lib/email-enabled";

type Email = { to: string; subject: string; text: string };

/**
 * Sends one plain-text email through Resend. It never throws: a failure must not change the reply to the
 * person at the form, because that would show whether an address has an account.
 */
export async function sendEmail({ to, subject, text }: Email) {
    if (!EMAIL_ENABLED) return;
    const key = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!key || !from) {
        if (process.env.NODE_ENV === "development") console.log(`[email not sent: ${subject}]\n${text}`);
        else console.error("Email is not set up: RESEND_API_KEY and EMAIL_FROM are both needed.");
        return;
    }
    try {
        const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
            body: JSON.stringify({ from, to: [to], subject, text }),
            signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) console.error(`Resend answered ${res.status} for "${subject}"`);
    } catch (error) {
        console.error(`Could not reach Resend for "${subject}":`, error);
    }
}
