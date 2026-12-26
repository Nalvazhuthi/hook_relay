import { defineConfig, env } from "prisma/config";

try {
  process.loadEnvFile?.();
} catch {
  // .env not found; rely on existing environment variables
}

export default defineConfig({
  schema: "src/prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
  },
});
