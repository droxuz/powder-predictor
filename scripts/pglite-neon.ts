import { PGlite } from "@electric-sql/pglite";

// The Neon client sends text parameters and parses text results itself, so PGlite must do neither.
const asText = Object.fromEntries(Array.from({ length: 5000 }, (_, oid) => [oid, (v: unknown) => v as string]));

type Query = { query: string; params?: unknown[] };

/** Answers Neon's HTTP query protocol from an in-process Postgres, for tests and local development. */
export function neonHandler(db: PGlite) {
    const run = async (on: Pick<PGlite, "query">, { query, params = [] }: Query) => {
        const res = await on.query(query, params, { rowMode: "array", parsers: asText, serializers: asText });
        return {
            command: query.trim().split(/\s/, 1)[0].toUpperCase(),
            fields: res.fields,
            rows: res.rows,
            rowCount: /^\s*(select|with)/i.test(query) ? res.rows.length : (res.affectedRows || res.rows.length),
        };
    };
    return async (body: string): Promise<Response> => {
        const input = JSON.parse(body) as Query | { queries: Query[] };
        try {
            if (!("queries" in input)) return Response.json(await run(db, input));
            const results = await db.transaction(async (tx) => {
                const out = [];
                for (const q of input.queries) out.push(await run(tx as unknown as PGlite, q));
                return out;
            });
            return Response.json({ results });
        } catch (error) {
            const { message, code, detail, constraint } = error as Record<string, string>;
            return Response.json({ message, code, detail, constraint }, { status: 400 });
        }
    };
}
