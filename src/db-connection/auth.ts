import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { after } from "next/server";
import { sql } from "@/db-connection/db";
import { neonDialect } from "@/db-connection/neon-dialect";
import { sendEmail } from "@/lib/email";
import { NAME_ERROR, PASSWORD_MAX, PASSWORD_MIN, isName } from "@/lib/validation";

const baseURL = () => process.env.BETTER_AUTH_URL ?? process.env.APP_BASE_URL ?? "http://localhost:3000";

const HOUR = 3600;

function createAuth() {
    return betterAuth({
        baseURL: baseURL(),
        secret: process.env.BETTER_AUTH_SECRET,
        telemetry: { enabled: false },
        database: { dialect: neonDialect(sql), type: "postgres" },
        emailAndPassword: {
            enabled: true,
            requireEmailVerification: true,
            minPasswordLength: PASSWORD_MIN,
            maxPasswordLength: PASSWORD_MAX,
            revokeSessionsOnPasswordReset: true,
            sendResetPassword: ({ user, token }) =>
                sendEmail({
                    to: user.email,
                    subject: "Reset your Powder Predictor password",
                    text: `Choose a new password here:\n${baseURL()}/reset-password?token=${token}\n\nThe link works for 1 hour. If you didn't ask for it, ignore this email.`,
                }),
            onExistingUserSignUp: ({ user }) =>
                sendEmail({
                    to: user.email,
                    subject: "You already have a Powder Predictor account",
                    text: `Someone tried to sign up with this address, which already has an account. If that was you, log in or reset your password here:\n${baseURL()}/account`,
                }),
        },
        emailVerification: {
            sendOnSignUp: true,
            autoSignInAfterVerification: true,
            sendVerificationEmail: ({ user, url }) =>
                sendEmail({
                    to: user.email,
                    subject: "Confirm your email for Powder Predictor",
                    text: `Confirm your email to start using your account:\n${url}\n\nThe link works for 1 hour. If you didn't sign up, ignore this email.`,
                }),
        },
        user: { deleteUser: { enabled: true } },
        session: { expiresIn: 30 * 86_400, updateAge: 86_400 },
        // Counts live in the database, so they hold across restarts and server instances.
        rateLimit: {
            enabled: true,
            storage: "database",
            window: 60,
            max: 30,
            customRules: {
                "/sign-in/email": { window: 60, max: 5 },
                "/sign-up/email": { window: HOUR, max: 3 },
                "/request-password-reset": { window: HOUR, max: 3 },
                "/reset-password": { window: HOUR, max: 3 },
                "/send-verification-email": { window: HOUR, max: 3 },
            },
        },
        hooks: {
            // Names are public beside reports, so they follow one safe pattern.
            before: createAuthMiddleware(async (ctx) => {
                const setsName = ctx.path === "/sign-up/email" || (ctx.path === "/update-user" && ctx.body?.name !== undefined);
                if (setsName && !isName(ctx.body?.name)) throw new APIError("BAD_REQUEST", { message: NAME_ERROR });
            }),
        },
        advanced: {
            // Vercel sets this header itself, so a client cannot fake its address.
            ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for"] },
            useSecureCookies: true,
            defaultCookieAttributes: { httpOnly: true, secure: true, sameSite: "lax" },
            // Emails go out after the reply, so its timing does not show whether an address has an account.
            backgroundTasks: {
                handler: (task) => {
                    try {
                        after(() => task);
                    } catch {
                        void task; // Outside a Next.js request, such as in tests.
                    }
                },
            },
        },
    });
}

let instance: ReturnType<typeof createAuth> | undefined;

/** Null until BETTER_AUTH_SECRET is set. Public pages work without it. */
export function getAuth() {
    if (!process.env.BETTER_AUTH_SECRET) return null;
    return (instance ??= createAuth());
}

export type Member = { id: string; name: string; email: string };

/** The signed-in member, checked against the session table on every call. */
export async function currentMember(req: Request): Promise<Member | null> {
    const session = await getAuth()?.api.getSession({ headers: req.headers });
    if (!session?.user.emailVerified) return null;
    const { id, name, email } = session.user;
    return { id, name, email };
}
