const reply = (body: object, status: number, headers: Record<string, string> = {}) =>
    Response.json(body, { status, headers: { "Cache-Control": "private, no-store", ...headers } });

export const ok = (data: unknown, status = 200) => reply({ success: true, data }, status);

/** Public data that the CDN may serve for 10 minutes. Browsers still ask the CDN each time. */
export const okPublic = (data: unknown) =>
    reply({ success: true, data }, 200, { "Cache-Control": "public, max-age=0, s-maxage=600" });

export const fail = (message: string, status: number) => reply({ success: false, message }, status);

export const tooMany = (retryAfterSeconds: number) =>
    reply({ success: false, message: "Too many requests." }, 429, { "Retry-After": String(retryAfterSeconds) });
