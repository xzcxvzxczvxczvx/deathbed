import Link from "next/link";
import { and, asc, isNotNull } from "drizzle-orm";
import { db } from "@/db/client";
import { categories, products } from "@/db/schema";
import { withRetry } from "@/db/retry";
import ShopClient from "./shop/ShopClient";
import Gremlin from "./Gremlin";
import GremlinFollow from "./GremlinFollow";
import StickyBrand from "./StickyBrand";
import DeathbedGlow from "./DeathbedGlow";
import ScrollToProducts from "./ScrollToProducts";
import CartButton from "./cart/CartButton";
import ReviewsSlider from "./ReviewsSlider";
import DeathbedArt from "./shop/DeathbedArt";

export const dynamic = "force-dynamic";

const DEATHBED_ART = `█████  ██████  ████  ██████ █    █ █████  ██████ █████
█    █ █      █    █   ██   █    █ █    █ █      █    █
█    █ █████  █    █   ██   ██████ █████  █████  █    █
█    █ █      ██████   ██   █    █ █    █ █      █    █
█    █ █      █    █   ██   █    █ █    █ █      █    █
█████  ██████ █    █   ██   █    █ █████  ██████ █████ `;


export default async function Home() {
  const [allCats, allProds] = await Promise.all([
    withRetry(() => db.select().from(categories).orderBy(asc(categories.sortOrder))),
    withRetry(() =>
      db
        .select()
        .from(products)
        .where(isNotNull(products.categoryId))
        .orderBy(asc(products.name)),
    ),
  ]);

  // Hide the "testing" category outside of local dev so deployed builds
  // (Vercel preview + production) don't expose the test-checkout card.
  const showTesting = process.env.NODE_ENV !== "production";
  const cats = showTesting ? allCats : allCats.filter((c) => c.id !== "testing");
  const prods = showTesting ? allProds : allProds.filter((p) => p.categoryId !== "testing");

  return <HomeView cats={cats} prods={prods} />;
}

function HomeView({ cats, prods }: { cats: any[]; prods: any[] }) {
  return (
    <div id="top">
      <ScrollToProducts />
      <StickyBrand />
      <section className="hero-min">
        <div className="tui-banner-wrap">
          <DeathbedGlow art={DEATHBED_ART} categories={cats} />
        </div>
        <GremlinFollow />
      </section>

      <div className="marquee-row" aria-hidden="true">
        <div className="marquee-track">
          <span>{"~/deathbed     ".repeat(40)}</span>
          <span>{"~/deathbed     ".repeat(40)}</span>
        </div>
      </div>

      <div className="max-w-[1200px] mx-auto px-4 md:px-6 lg:px-8">
      <section id="products" className="pb-16 relative">
        <div className="section-bg-art" aria-hidden="true"><DeathbedArt /></div>
        <div className="relative z-10 flex flex-col items-center justify-center gap-3 mb-12">
          <h2 className="section-title !mb-0">Shop <span className="brand-text">deathbed</span></h2>
          <div className="shop-title-socials hidden lg:inline-flex items-center gap-4">
            <a href="https://discord.gg/deathbed" target="_blank" rel="noopener" aria-label="Discord" className="socials-icon socials-icon-inline">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.249a18.36 18.36 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.249.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.331c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.974 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
              </svg>
            </a>
            <a href="https://t.me/deathbedgateway" target="_blank" rel="noopener" aria-label="Telegram" className="socials-icon socials-icon-tele socials-icon-inline">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
              </svg>
            </a>
          </div>
        </div>
        <div className="relative z-10"><ShopClient categories={cats} products={prods} /></div>
      </section>

      <section id="reviews" className="py-16 relative">
        <div className="section-bg-art" aria-hidden="true"><DeathbedArt /></div>
        <h2 className="section-title relative z-10">What Customers <span className="brand-text">Say</span></h2>
        <div className="relative z-10"><ReviewsSlider /></div>
      </section>

      <section id="faq" className="py-16 relative">
        <div className="section-bg-art marquee" aria-hidden="true">
          <div className="bg-art-track">
            <DeathbedArt />
            <DeathbedArt />
            <DeathbedArt />
            <DeathbedArt />
          </div>
        </div>
        <h2 className="section-title relative z-10">Frequently Asked <span className="brand-text">Questions</span></h2>
        <div className="relative z-10 max-w-[760px] mx-auto flex flex-col gap-3">
          {[
            {
              q: "How fast is delivery?",
              a: "Most digital products (Discord Nitro, subscriptions, Steam keys) are delivered within minutes of payment confirmation. Server boosts apply once you choose your server. Game boosting starts within 1-2 hours.",
            },
            {
              q: "What payment methods do you accept?",
              a: "We accept crypto (BTC, ETH, USDT on TRC20 and ERC20, LTC, SOL, DOGE, BNB) through NowPayments. Payments confirm on-chain in 5-30 minutes typically.",
            },
            {
              q: "How does game boosting work?",
              a: "Pick your current rank and target rank in the calculator. After paying, a booster contacts you on Discord to schedule. Solo (we play on your account) or Duo (we queue with you).",
            },
            {
              q: "Are these legit / will I get banned?",
              a: "Subscriptions and keys come from regional pricing — fully legitimate, never been an issue. For boosting, we use VPN matching to your region and human boosters (no scripts/cheats).",
            },
            {
              q: "What if my deliverable doesn't work?",
              a: "Open a ticket on our Discord. We replace any non-working item within 24 hours, no questions.",
            },
            {
              q: "Can I get a refund?",
              a: "Refunds are issued for undelivered orders. Once a product is delivered (key revealed, Nitro applied, boost started), we can't refund — but we'll fix any issue.",
            },
          ].map((f) => (
            <details
              key={f.q}
              className="group bg-[rgb(15_18_23/0.7)] backdrop-blur-sm border border-[var(--border)] rounded-xl px-4 py-3 sm:px-5 sm:py-4 transition-colors hover:border-[rgb(152_200_237/0.25)]"
            >
              <summary className="flex justify-between items-center cursor-pointer list-none font-semibold text-sm sm:text-base">
                <span>{f.q}</span>
                <span className="text-[var(--primary)] text-lg transition-transform group-open:rotate-45 ml-3 flex-shrink-0">+</span>
              </summary>
              <p className="mt-3 text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                {f.a}
              </p>
            </details>
          ))}
        </div>
      </section>

      <section id="features" className="py-16 relative">
        <div className="section-bg-art" aria-hidden="true"><DeathbedArt /></div>
        <h2 className="section-title relative z-10">Why Choose <span className="brand-text">deathbed</span>?</h2>
        <div className="relative z-10 flex gap-5 justify-center flex-wrap">
          {[
            {
              title: "Reliable Delivery",
              body: "Delivered correctly the first time, every time.",
              icon: (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M13 2L3 14h7l-1 8 11-13h-8l1-7z" />
                </svg>
              ),
            },
            {
              title: "Lowest Prices",
              body: "Unmatched prices across every product we sell.",
              icon: (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M21.41 11.58l-9-9A1.99 1.99 0 0 0 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM5.5 7A1.5 1.5 0 1 1 5.5 4a1.5 1.5 0 0 1 0 3z" />
                </svg>
              ),
            },
          ].map((f) => (
            <div key={f.title} className="feature-card w-[calc(50%-10px)] sm:w-[300px]">
              <div className="feature-icon">{f.icon}</div>
              <h3 className="text-base font-bold mb-2">{f.title}</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {[
        {
          id: "terms",
          title: "Terms of",
          accent: "Service",
          body: [
            "By purchasing from deathbed you confirm you're at least 18 years old (or have parental consent) and that any account credentials you give us are yours to share.",
            "All products are delivered digitally — you'll receive a code, gift link, or service via the email you provided at checkout.",
            "We reserve the right to refuse, cancel, or refund any order we believe to be fraudulent, abusive, or in violation of a third-party platform's terms.",
            "Reselling our deliverables in bulk without prior agreement is not permitted.",
          ],
        },
        {
          id: "privacy",
          title: "Privacy",
          accent: "Policy",
          body: [
            "We collect the minimum data needed to deliver your order: email address, order details, and (for boosts) the in-game username or server invite you supplied.",
            "Payment is processed through NowPayments — we never see your card or wallet credentials. We store only the payment ID for status updates.",
            "We do not sell, rent, or share your data with third parties beyond what is required to fulfill your order.",
            "You can request deletion of your order history by contacting us on Discord.",
          ],
        },
        {
          id: "refunds",
          title: "Refund",
          accent: "Policy",
          body: [
            "Refunds are issued in full for orders we have not yet delivered.",
            "Once a deliverable has been redeemed (key revealed, Nitro applied, boost initiated, subscription activated), we cannot issue a refund — but we'll replace anything that doesn't work as advertised within 24 hours.",
            "If a product is permanently out of stock after purchase, you'll receive a full refund or store credit, your choice.",
            "Chargebacks before contacting support will result in a permanent ban from our store.",
          ],
        },
      ].map((s, idx) => {
        // Privacy (idx 1) uses a STATIC flat ASCII (no belt). TOS and Refund use
        // the moving marquee belt with arched per-letter offsets.
        const isStaticFlat = idx === 1;
        return (
          <section key={s.id} id={s.id} className="py-16 relative">
            {isStaticFlat ? (
              <div className="section-bg-art" aria-hidden="true"><DeathbedArt /></div>
            ) : (
              <div className="section-bg-art marquee" aria-hidden="true">
                <div className="bg-art-track">
                  <DeathbedArt />
                  <DeathbedArt />
                  <DeathbedArt />
                  <DeathbedArt />
                </div>
              </div>
            )}
            <h2 className="section-title relative z-10">
              {s.title} <span className="brand-text">{s.accent}</span>
            </h2>
            <div className="relative z-10 max-w-[760px] mx-auto flex flex-col gap-3">
              {s.body.map((para, i) => (
                <p
                  key={i}
                  className="bg-[rgb(15_18_23/0.7)] backdrop-blur-sm border border-[var(--border)] rounded-xl px-4 py-3 sm:px-5 sm:py-4 text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed"
                >
                  {para}
                </p>
              ))}
            </div>
          </section>
        );
      })}

      <footer className="footer-bar">
        <div className="flex flex-row justify-between items-center gap-2 sm:gap-4 text-[0.4rem] leading-tight sm:text-sm sm:leading-normal text-[var(--text-dim)] whitespace-nowrap">
          <p>&copy; 2026 <span className="brand-text font-bold">deathbed</span>. All rights reserved.</p>
          <p>Premium digital products at unbeatable prices.</p>
        </div>
      </footer>
      </div>
    </div>
  );
}
