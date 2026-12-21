# Deathbed

A digital-goods store with crypto checkout, and the internal tools that run it.

| App | Purpose |
|---|---|
| `deathbed` | Storefront: products, crypto checkout, coupons, order tracking, reviews |
| `deathbed-admin` | Orders, inventory, pricing, coupons, staff, affiliates, payouts and payroll |
| `deathbed-work` | Employee portal: orders, delivery, inbox, reviews |
| `deathbed-affiliate` | Affiliate earnings and payout settings |
| `deathbed-gateway` | Links to the other panels |
| `deathbed-sheets` | Placeholder panel |

Stack: Next.js 16, React 19, TypeScript, Tailwind 4, Drizzle ORM, Neon Postgres, NOWPayments, Turnkey.

Each app runs on its own: `npm install && npm run dev` inside its folder. Configuration comes from environment variables, which are not included.
