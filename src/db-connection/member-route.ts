import { type Member, currentMember } from "@/db-connection/auth";
import { fail } from "@/lib/replies";

/** Wraps a route only members may call. The handler runs with the member the session belongs to. */
export function memberRoute<Context>(handler: (req: Request, member: Member, context: Context) => Promise<Response>) {
    return async (req: Request, context: Context): Promise<Response> => {
        try {
            const member = await currentMember(req);
            if (!member) return fail("Log in first.", 401);
            return await handler(req, member, context);
        } catch (error) {
            console.error("Member route failed:", error);
            return fail("Something went wrong. Try again.", 500);
        }
    };
}

export type IdContext = { params: Promise<{ id: string }> };

/** The [id] part of the path, or null if it is not a hill ID. */
export async function hillIdFrom(context: IdContext) {
    const id = Number((await context.params).id);
    return Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : null;
}
