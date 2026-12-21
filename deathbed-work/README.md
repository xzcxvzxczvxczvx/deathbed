# deathbed-employee

Employee-facing order panel. Mirrors the `deathbed-admin` stack (Next.js 16 App Router, Tailwind v4, Drizzle ORM + Neon).

## Env vars

- `EMPLOYEE_PASSWORD` — password gating the panel (set in `.env.local` or Vercel)
- `DATABASE_URL` — Neon Postgres connection string (shared with admin)

## Run

```
npm install
npm run dev
```

Visit http://localhost:3000 → redirects to `/login`.
