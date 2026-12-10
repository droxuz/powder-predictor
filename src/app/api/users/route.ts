import { sql } from "@/db-connection/db";
import { fail, hashPassword, readCredentials, startSession } from "@/db-connection/auth";
import { credentialsError } from "@/lib/validation";

/** Sign up, then log the new user in. */
export async function POST(req: Request) {
    const { username, password } = await readCredentials(req);
    const problem = credentialsError(username, password);
    if (problem) return fail(problem, 400);

    const [user] = await sql`
        INSERT INTO users (username, password_hash)
        VALUES (${username}, ${await hashPassword(password)})
        ON CONFLICT (username) DO NOTHING
        RETURNING id, username`;
    if (!user) return fail("That username is taken.", 409);

    await startSession(user.id);
    return Response.json({ success: true, data: user }, { status: 201 });
}
