import { defineConfig } from "prisma/config";

// DATABASE_URL is only needed for migrate commands; `prisma generate` runs without it in CI.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "postgresql://unset@127.0.0.1:5432/unset" },
});
