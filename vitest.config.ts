import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    // A placeholder: tests answer the Neon client in process and never open a connection.
    env: { DATABASE_URL: "postgresql://test:test@db.invalid/test" },
    hookTimeout: 30_000,
  },
});
