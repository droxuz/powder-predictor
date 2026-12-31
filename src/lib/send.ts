export type Member = { id: string; name: string; email: string };

export class RequestError extends Error {
    constructor(message: string, readonly code?: string) {
        super(message);
    }
}

const FALLBACK = "Something went wrong. Try again.";

function waitMessage(res: Response) {
    const minutes = Math.ceil(Number(res.headers.get("retry-after") ?? 60) / 60);
    return `Too many tries. Wait ${minutes === 1 ? "a minute" : `${minutes} minutes`} and try again.`;
}

function request(url: string, method: string, body?: unknown) {
    return fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });
}

/** Calls one of our `{ success, data, message }` routes and throws its message on failure. */
export async function send<T>(url: string, method = "GET", body?: unknown): Promise<T> {
    const res = await request(url, method, body);
    if (res.status === 429 && res.headers.has("retry-after")) throw new RequestError(waitMessage(res));
    const json = await res.json().catch(() => null);
    if (!json?.success) throw new RequestError(json?.message ?? FALLBACK);
    return json.data;
}

/** Calls a Better Auth route, such as "sign-in/email", and throws its message on failure. */
export async function authPost(path: string, body: object = {}) {
    const res = await request(`/api/auth/${path}`, "POST", body);
    if (res.ok) return;
    if (res.status === 429) throw new RequestError(waitMessage(res));
    const json = await res.json().catch(() => null);
    throw new RequestError(json?.message ?? FALLBACK, json?.code);
}
