import type { NeonQueryFunction } from "@neondatabase/serverless";
import { type DatabaseConnection, type Dialect, PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler } from "kysely";

const noTransactions = async () => {
    throw new Error("Neon's HTTP client has no interactive transactions. Use sql.transaction([...]).");
};

/** Lets Better Auth query through the same HTTP client as the rest of the app. */
export function neonDialect(sql: NeonQueryFunction<false, false>): Dialect {
    const connection: DatabaseConnection = {
        async executeQuery(query) {
            const result = await sql.query(query.sql, [...query.parameters], { fullResults: true });
            return { rows: result.rows as never[], numAffectedRows: BigInt(result.rowCount ?? 0) };
        },
        streamQuery() {
            throw new Error("Neon's HTTP client cannot stream rows.");
        },
    };
    return {
        createAdapter: () => new PostgresAdapter(),
        createIntrospector: (db) => new PostgresIntrospector(db),
        createQueryCompiler: () => new PostgresQueryCompiler(),
        createDriver: () => ({
            init: async () => {},
            acquireConnection: async () => connection,
            beginTransaction: noTransactions,
            commitTransaction: noTransactions,
            rollbackTransaction: noTransactions,
            releaseConnection: async () => {},
            destroy: async () => {},
        }),
    };
}
