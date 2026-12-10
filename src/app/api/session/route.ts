import { checkLogin, currentUser, endSession, fail, readCredentials, startSession } from "@/db-connection/auth";
import { PASSWORD_MAX } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Who is logged in, or null. */
export async function GET() {
    return Response.json({ success: true, data: await currentUser() });
}

/** Log in. */
export async function POST(req: Request) {
    const { username, password } = await readCredentials(req);
    const user = password.length <= PASSWORD_MAX ? await checkLogin(username, password) : null;
    if (!user) return fail("Wrong username or password.", 401);

    await startSession(user.id);
    return Response.json({ success: true, data: user });
}

/** Log out. */
export async function DELETE() {
    await endSession();
    return Response.json({ success: true, data: null });
}
