import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    // A placeholder: tests answer the Neon client in process and never open a connection.
    env: {
      DATABASE_URL: "postgresql://test:test@db.invalid/test",
      BETTER_AUTH_SECRET: "only-for-tests-only-for-tests-only-for-tests",
      BETTER_AUTH_URL: "http://localhost:3000",
      NEXT_PUBLIC_EMAIL_ENABLED: "true",
      RESEND_API_KEY: "test-key",
      EMAIL_FROM: "Powder Predictor <test@example.com>",
    },
    hookTimeout: 30_000,
  },
});
