import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { after } from "next/server";
import { sql } from "@/db-connection/db";
import { neonDialect } from "@/db-connection/neon-dialect";
import { sendEmail } from "@/lib/email";
import { EMAIL_ENABLED } from "@/lib/email-enabled";
import { EMAIL_MAX, NAME_ERROR, PASSWORD_ERROR, PASSWORD_MAX, PASSWORD_MIN, isName, isPassword } from "@/lib/validation";

const baseURL = () => process.env.BETTER_AUTH_URL ?? process.env.APP_BASE_URL ?? "http://localhost:3000";

const HOUR = 3600;

const refuse = (message: string) => new APIError("BAD_REQUEST", { message });

/** What Better Auth does not check itself, for each route that needs more. */
const CHECKS: Record<string, (body: Record<string, unknown>) => Promise<void> | void> = {
    "/sign-up/email": async ({ name, email, password, image }) => {
        if (!isName(name)) throw refuse(NAME_ERROR);
        if (!isPassword(password)) throw refuse(PASSWORD_ERROR);
        if (String(email).length > EMAIL_MAX) throw refuse("That email address is too long.");
        if (image !== undefined) throw refuse("Profile images are not supported.");
        // A unique index backs this up when two sign-ups race.
        const [taken] = await sql`SELECT 1 FROM "user" WHERE "name" = ${name}`;
        if (taken) throw refuse("That username is taken.");
    },
    "/reset-password": ({ newPassword }) => {
        if (!isPassword(newPassword)) throw refuse(PASSWORD_ERROR);
    },
    // Without this, a session under a day old could delete the account with no password.
    "/delete-user": ({ password }) => {
        if (typeof password !== "string" || !password) throw refuse("Enter your password to delete your account.");
    },
};

function createAuth() {
    return betterAuth({
        baseURL: baseURL(),
        secret: process.env.BETTER_AUTH_SECRET,
        telemetry: { enabled: false },
        database: { dialect: neonDialect(sql), type: "postgres" },
        emailAndPassword: {
            enabled: true,
            requireEmailVerification: EMAIL_ENABLED,
            minPasswordLength: PASSWORD_MIN,
            maxPasswordLength: PASSWORD_MAX,
            revokeSessionsOnPasswordReset: true,
            sendResetPassword: !EMAIL_ENABLED ? undefined : ({ user, token }) =>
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
            sendOnSignUp: EMAIL_ENABLED,
            autoSignInAfterVerification: true,
            sendVerificationEmail: !EMAIL_ENABLED ? undefined : ({ user, url }) =>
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
            before: createAuthMiddleware(async (ctx) => {
                await CHECKS[ctx.path]?.(ctx.body ?? {});
            }),
        },
        advanced: {
            // Vercel sets this header itself, so a client cannot fake its address.
            ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for"] },
            // The default, but Better Auth drops it under test. Said here so tests check it too.
            disableOriginCheck: false,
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
    if (!session || (EMAIL_ENABLED && !session.user.emailVerified)) return null;
    const { id, name, email } = session.user;
    return { id, name, email };
}
