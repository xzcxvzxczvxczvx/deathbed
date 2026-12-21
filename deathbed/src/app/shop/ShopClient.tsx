"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Category, Product } from "@/db/schema";
import ProductModal from "./ProductModal";
import HeroSnapshot from "./HeroSnapshot";
import BoostModal from "./BoostModal";
import SubscriptionGroupModal from "./SubscriptionGroupModal";
import { useCurrency } from "../CurrencyContext";

const BOOST_CAT = "server-boosts";

// Subscription brands that have multiple duration variants get collapsed into
// a single card. Clicking the card opens a picker modal, then continues to
// the normal product detail / checkout step for the chosen variant.
const SUBSCRIPTION_GROUPS: Record<string, { name: string; ids: string[] }> = {
  netflix: {
    name: "Netflix",
    ids: ["netflix-1mo", "netflix-3mo", "netflix-6mo", "netflix-12mo"],
  },
  spotify: {
    name: "Spotify Premium Individual",
    ids: ["spotify-1mo", "spotify-2mo", "spotify-3mo", "spotify-12mo"],
  },
  "youtube-premium": {
    name: "YouTube Premium",
    ids: ["youtube-premium-1mo", "youtube-premium-3mo", "youtube-premium-12mo"],
  },
  "chatgpt-codex": {
    name: "ChatGPT Plus & Codex",
    ids: ["chatgpt-codex-1mo", "chatgpt-codex-12mo"],
  },
};

type GroupCard = {
  kind: "group";
  key: string;
  name: string;
  imageUrl: string | null;
  variants: Product[];
  cheapest: number;
};
type ProductCard = { kind: "product"; product: Product };
type ShopCard = GroupCard | ProductCard;

function foldGroups(items: Product[]): ShopCard[] {
  const idToGroupKey = new Map<string, string>();
  for (const [key, g] of Object.entries(SUBSCRIPTION_GROUPS)) {
    for (const id of g.ids) idToGroupKey.set(id, key);
  }
  const groups = new Map<string, GroupCard>();
  const out: ShopCard[] = [];
  for (const p of items) {
    const key = idToGroupKey.get(p.id);
    if (!key) { out.push({ kind: "product", product: p }); continue; }
    let g = groups.get(key);
    if (!g) {
      g = {
        kind: "group",
        key,
        name: SUBSCRIPTION_GROUPS[key].name,
        imageUrl: p.imageUrl,
        variants: [],
        cheapest: Number(p.price),
      };
      groups.set(key, g);
      out.push(g);
    }
    g.variants.push(p);
    if (Number(p.price) < g.cheapest) g.cheapest = Number(p.price);
    if (!g.imageUrl && p.imageUrl) g.imageUrl = p.imageUrl;
  }
  for (const g of groups.values()) {
    g.variants.sort((a, b) => Number(a.price) - Number(b.price));
  }
  return out;
}

function readSaved(): { cat: string; dur: "all" | "1mo" | "3mo"; y: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const y = sessionStorage.getItem("shopScrollY");
    if (y === null) return null;
    const cat = sessionStorage.getItem("shopCat") ?? "";
    const dur = (sessionStorage.getItem("shopDur") as "all" | "1mo" | "3mo") ?? "all";
    return { cat, dur, y: parseInt(y, 10) };
  } catch {
    return null;
  }
}

// Wrap a state update in a View Transition so the browser snapshots before/after
// and crossfades + tweens size between them. Falls back to instant swap.
function withViewTransition(cb: () => void) {
  type DocWithVT = Document & { startViewTransition?: (cb: () => void) => unknown };
  const doc = document as DocWithVT;
  if (typeof doc.startViewTransition === "function") {
    doc.startViewTransition(() => { flushSync(cb); });
  } else {
    cb();
  }
}

export default function ShopClient({
  categories,
  products,
}: {
  categories: Category[];
  products: Product[];
}) {
  // Default to Server Boosts for first-time visitors. localStorage / sessionStorage
  // preferences still take priority via the restore effect below.
  const defaultCat =
    categories.find((c) => c.id === "server-boosts")?.id ?? categories[0]?.id ?? "";
  const [activeCat, setActiveCat] = useState<string>(defaultCat);
  const [activeDur, setActiveDur] = useState<"all" | "1mo" | "3mo">("all");
  const [selected, setSelected] = useState<Product | null>(null);
  const [groupSelected, setGroupSelected] = useState<GroupCard | null>(null);
  const { format } = useCurrency();
  const [boostSelected, setBoostSelected] = useState<{ game: "valorant" | "rivals"; productId: string } | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [showArrow, setShowArrow] = useState(false);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const router = useRouter();

  // Restore saved category/duration before first paint.
  useLayoutEffect(() => {
    try {
      const saved = readSaved();
      const fromSession = saved?.cat;
      const persisted = localStorage.getItem("shopCat");
      const cat = fromSession || persisted || "";
      if (cat && categories.some((c) => c.id === cat)) setActiveCat(cat);

      const dur = saved?.dur ?? (localStorage.getItem("shopDur") as "all" | "1mo" | "3mo" | null);
      if (dur === "all" || dur === "1mo" || dur === "3mo") setActiveDur(dur);
    } catch {}
    setHydrated(true);
  }, [categories]);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem("shopCat", activeCat); } catch {}
  }, [activeCat, hydrated]);
  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem("shopDur", activeDur); } catch {}
  }, [activeDur, hydrated]);

  // Restore scroll synchronously once the products grid is in the DOM, then reveal.
  useLayoutEffect(() => {
    const saved = readSaved();
    if (!saved || !Number.isFinite(saved.y)) {
      document.documentElement.style.visibility = "";
      return;
    }
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    window.scrollTo(0, saved.y);
    requestAnimationFrame(() => {
      window.scrollTo(0, saved.y);
      html.style.visibility = "";
      html.style.scrollBehavior = prev;
      sessionStorage.removeItem("shopScrollY");
      sessionStorage.removeItem("shopCat");
      sessionStorage.removeItem("shopDur");
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      document.documentElement.style.visibility = "";
    }, 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      try {
        sessionStorage.removeItem("shopScrollY");
        sessionStorage.removeItem("shopCat");
        sessionStorage.removeItem("shopDur");
      } catch {}
      document.documentElement.style.visibility = "";
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // Show a "scroll down" arrow when the grid has more than 2 rows AND its
  // bottom is still below the viewport. Re-measures on swap, resize, scroll.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => {
      const cards = Array.from(grid.children) as HTMLElement[];
      if (cards.length === 0) { setShowArrow(false); return; }
      const tops = new Set<number>();
      for (const c of cards) tops.add(Math.round(c.offsetTop));
      const rows = tops.size;
      const rect = grid.getBoundingClientRect();
      setShowArrow(rows > 2 && rect.bottom > window.innerHeight + 40);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(grid);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [activeCat, activeDur, products]);

  const filtered = useMemo(() => {
    const list = products.filter((p) => {
      const catMatch = p.categoryId === activeCat;
      const durMatch =
        activeCat !== BOOST_CAT || activeDur === "all" || p.durationTag === activeDur;
      return catMatch && durMatch;
    });
    if (activeCat === BOOST_CAT || activeCat === "game-boosting") {
      list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    }
    return list;
  }, [activeCat, activeDur, products]);

  const cards = useMemo(() => foldGroups(filtered), [filtered]);

  const switchCat = (id: string) => withViewTransition(() => {
    setActiveCat(id);
    setActiveDur("all");
  });
  const switchDur = (d: "all" | "1mo" | "3mo") => withViewTransition(() => setActiveDur(d));

  return (
    <div className="shop-section">
      {/* Category tabs */}
      <div className="flex flex-wrap gap-1.5 mb-6">
        {categories.map((c) => (
          <TabButton
            key={c.id}
            active={activeCat === c.id}
            onClick={() => switchCat(c.id)}
          >
            {c.name}
          </TabButton>
        ))}
      </div>

      {/* Boost duration subtabs */}
      {activeCat === BOOST_CAT && (
        <div className="flex flex-wrap gap-1.5 mb-6">
          <TabButton
            active={activeDur === "1mo"}
            onClick={() => switchDur(activeDur === "1mo" ? "all" : "1mo")}
          >
            1 Month
          </TabButton>
          <TabButton
            active={activeDur === "3mo"}
            onClick={() => switchDur(activeDur === "3mo" ? "all" : "3mo")}
          >
            3 Months
          </TabButton>
        </div>
      )}

      {/* Product grid */}
      <div
        ref={gridRef}
        className="shop-grid grid gap-1.5 sm:gap-3 grid-cols-3 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] items-stretch"
      >
        {cards.map((card) => {
          const cardClass =
            "text-left bg-[rgb(19_23_31/0.72)] backdrop-blur-sm border border-[var(--border)] rounded-2xl overflow-hidden transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-[rgb(152_200_237/0.30)] hover:shadow-[0_12px_36px_rgba(220,38,38,0.18)] flex flex-col cursor-pointer";

          if (card.kind === "group") {
            const g = card;
            return (
              <button
                key={`group:${g.key}`}
                type="button"
                onClick={() => setGroupSelected(g)}
                className={cardClass}
              >
                {g.imageUrl && (
                  <div className="relative w-full aspect-[460/200] flex items-center justify-center p-2 sm:p-3 bg-gradient-to-br from-[rgb(46_119_176/0.12)] to-[rgb(152_200_237/0.04)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={g.imageUrl}
                      alt=""
                      loading="lazy"
                      className="h-[55%] w-[70%] object-contain opacity-85"
                    />
                  </div>
                )}
                <div className="flex flex-col gap-0.5 p-1.5 sm:gap-2 sm:p-4">
                  <h3 className="text-[0.52rem] leading-[1.25] sm:text-sm font-bold line-clamp-2 min-h-[2.5em]">{g.name}</h3>
                  <div className="flex items-baseline gap-1 sm:gap-2 mt-auto pt-0.5 sm:pt-1 flex-wrap">
                    <span className="text-[0.5rem] sm:text-[0.7rem] text-[var(--text-muted)] uppercase tracking-wider">from</span>
                    <span className="text-[0.6rem] sm:text-lg font-extrabold brand-text">{format(g.cheapest)}</span>
                    <span className="ml-auto text-[0.55rem] sm:text-[0.65rem] text-[var(--text-muted)]">{g.variants.length} options</span>
                  </div>
                </div>
              </button>
            );
          }

          const p = card.product;
          const isBrandLogo =
            !!p.imageUrl && !p.imageUrl.includes("steamstatic.com");
          const isServerBoost = p.categoryId === "server-boosts";
          const inner = (
            <>
              {isServerBoost ? (
                <div className="relative w-full aspect-[460/200] bg-[var(--bg)] overflow-hidden">
                  <div className="hero-snap-wrap">
                    <HeroSnapshot />
                  </div>
                </div>
              ) : (
                p.imageUrl && (
                  <div
                    className={`relative w-full aspect-[460/200] ${
                      isBrandLogo
                        ? "flex items-center justify-center p-2 sm:p-3 bg-gradient-to-br from-[rgb(46_119_176/0.12)] to-[rgb(152_200_237/0.04)]"
                        : "bg-black"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.imageUrl}
                      alt=""
                      loading="lazy"
                      className={
                        isBrandLogo
                          ? (p.id === "marvel-rivals-rank-boost"
                              ? "h-full w-[98%] object-contain object-bottom opacity-90"
                              : p.id === "valorant-rank-boost"
                              ? "h-full w-[80%] object-contain object-bottom opacity-90"
                              : "h-[55%] w-[70%] object-contain opacity-85")
                          : "w-full h-full object-cover"
                      }
                    />
                  </div>
                )
              )}
              <div className="flex flex-col gap-0.5 p-1.5 sm:gap-2 sm:p-4">
                <h3 className="text-[0.52rem] leading-[1.25] sm:text-sm font-bold line-clamp-2 min-h-[2.5em]">{p.name}</h3>
                <div className="flex items-baseline gap-1 sm:gap-2 mt-auto pt-0.5 sm:pt-1 flex-wrap">
                  <span className="text-[0.6rem] sm:text-lg font-extrabold brand-text">{format(Number(p.price))}</span>
                  {p.originalPrice && (
                    <span className="text-xs text-[var(--text-dim)] line-through">
                      {format(Number(p.originalPrice))}
                    </span>
                  )}
                  {p.originalPrice && (
                    <span className="ml-auto text-[0.6rem] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-green-500/15 text-[#4ade80] border border-green-500/25">
                      -{Math.round((1 - Number(p.price) / Number(p.originalPrice)) * 100)}%
                    </span>
                  )}
                  {!p.originalPrice && !p.inStock && (
                    <span className="ml-auto text-[0.6rem] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-500/15 text-[#f87171] border border-red-500/25">
                      Soon
                    </span>
                  )}
                </div>
              </div>
            </>
          );

          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                if (p.categoryId === "game-boosting") {
                  const isDesktop = typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches;
                  const game: "valorant" | "rivals" | null =
                    p.id === "valorant-rank-boost"
                      ? "valorant"
                      : p.id === "marvel-rivals-rank-boost"
                      ? "rivals"
                      : null;
                  if (isDesktop && game) {
                    setBoostSelected({ game, productId: p.id });
                    return;
                  }
                  const slug = game ?? p.id;
                  try {
                    sessionStorage.setItem("shopScrollY", String(window.scrollY));
                    sessionStorage.setItem("shopCat", activeCat);
                    sessionStorage.setItem("shopDur", activeDur);
                  } catch {}
                  router.push(`/boost/${slug}`);
                  return;
                }
                setSelected(p);
              }}
              className={cardClass}
            >
              {inner}
            </button>
          );
        })}
      </div>
      {cards.length === 0 && (
        <p className="text-center text-[var(--text-muted)] py-12">No products in this category.</p>
      )}
      {selected && (
        <ProductModal product={selected} onClose={() => setSelected(null)} />
      )}
      {groupSelected && (
        <SubscriptionGroupModal
          groupName={groupSelected.name}
          imageUrl={groupSelected.imageUrl}
          variants={groupSelected.variants}
          onClose={() => setGroupSelected(null)}
        />
      )}
      {boostSelected && (
        <BoostModal
          game={boostSelected.game}
          productId={boostSelected.productId}
          onClose={() => setBoostSelected(null)}
        />
      )}
      <button
        type="button"
        aria-label="Scroll down"
        onClick={() => window.scrollBy({ top: window.innerHeight * 0.7, behavior: "smooth" })}
        style={{
          opacity: showArrow ? 1 : 0,
          pointerEvents: showArrow ? "auto" : "none",
          transition: "opacity 280ms ease-out",
        }}
        className="fixed left-1/2 -translate-x-1/2 bottom-6 z-40 w-11 h-11 rounded-full flex items-center justify-center bg-[rgb(19_23_31/0.85)] backdrop-blur border border-[rgb(152_200_237/0.35)] text-[var(--primary)] shadow-[0_8px_24px_rgba(0,0,0,0.4)] hover:bg-[rgb(46_119_176/0.25)] hover:border-[rgb(152_200_237/0.6)] cursor-pointer animate-bounce"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1 text-xs sm:px-4 sm:py-2 sm:text-sm min-w-[88px] sm:min-w-[140px] rounded-full font-semibold border transition-all cursor-pointer ${
        active
          ? "bg-gradient-to-br from-[rgb(46_119_176/0.25)] to-[rgb(152_200_237/0.15)] border-[rgb(152_200_237/0.40)] text-[var(--primary)]"
          : "bg-white/[0.04] border-[var(--border)] text-[var(--text-muted)] hover:bg-[rgb(152_200_237/0.08)] hover:text-[var(--primary)]"
      }`}
    >
      {children}
    </button>
  );
}
