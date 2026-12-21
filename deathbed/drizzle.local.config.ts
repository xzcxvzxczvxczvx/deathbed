import { defineConfig } from "drizzle-kit";

// Sandbox config: push schema straight into an embedded PGlite dir.
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle-local",
  dialect: "postgresql",
  driver: "pglite",
  dbCredentials: {
    url: process.env.LOCAL_PG || "./local-pgdata",
  },
});
