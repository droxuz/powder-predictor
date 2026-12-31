export const ok = (data: unknown, status = 200) => Response.json({ success: true, data }, { status });

export const fail = (message: string, status: number) => Response.json({ success: false, message }, { status });
