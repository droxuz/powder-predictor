import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { sql } from "@/db-connection/db";

export type User = { id: number; username: string };

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const KEY_LENGTH = 64;
const SESSION_COOKIE = "pp_session";
const SESSION_DAYS = 30;

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

const toUser = (row: Record<string, unknown>): User => ({ id: Number(row.id), username: String(row.username) });

export const fail = (message: string, status: number) => Response.json({ success: false, message }, { status });

/** Reads `{ username, password }` from a JSON body; usernames are case-insensitive. */
export async function readCredentials(req: Request) {
    const body = await req.json().catch(() => ({}));
    return {
        username: String(body?.username ?? "").trim().toLowerCase(),
        password: String(body?.password ?? ""),
    };
}

export async function hashPassword(password: string) {
    const salt = randomBytes(16);
    const hash = await scryptAsync(password, salt, KEY_LENGTH);
    return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

async function verifyPassword(password: string, stored: string) {
    const [, salt, hash] = stored.split("$");
    const expected = Buffer.from(hash, "hex");
    const actual = await scryptAsync(password, Buffer.from(salt, "hex"), expected.length);
    return timingSafeEqual(actual, expected);
}

// Checked against when a username doesn't exist, so a failed login takes the same time
// whether or not the account is real.
const decoyHash = hashPassword(randomBytes(16).toString("hex"));

export async function checkLogin(username: string, password: string): Promise<User | null> {
    const [row] = await sql`SELECT id, username, password_hash FROM users WHERE username = ${username}`;
    const ok = await verifyPassword(password, row?.password_hash ?? (await decoyHash));
    return row && ok ? toUser(row) : null;
}

/** Stores only the token's hash; the raw token lives in an httpOnly cookie. */
export async function startSession(userId: number) {
    const token = randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
    await sql`DELETE FROM sessions WHERE expires_at < now()`;
    await sql`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (${sha256(token)}, ${userId}, ${expires})`;
    (await cookies()).set(SESSION_COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires,
    });
}

export async function endSession() {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (token) await sql`DELETE FROM sessions WHERE token_hash = ${sha256(token)}`;
    jar.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<User | null> {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const [row] = await sql`
        SELECT u.id, u.username
        FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ${sha256(token)} AND s.expires_at > now()`;
    return row ? toUser(row) : null;
}
