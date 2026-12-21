"use client";

import { useEffect, useRef, useState } from "react";

type Review = {
  stars: number;
  date: string;   // ISO date string (YYYY-MM-DD)
  product: string;
  body: string;
};

const DRAFT_KEY = "deathbed.reviews.draft.v2";

function fmtDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function Stars({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  const interactive = !!onChange;
  return (
    <div className="flex gap-0.5" role={interactive ? "radiogroup" : undefined} aria-label="Star rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!interactive}
          onClick={() => onChange?.(n)}
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
          className={`text-lg leading-none transition-colors ${n <= value ? "text-[#fbbf24]" : "text-[var(--text-dim)]"} ${interactive ? "cursor-pointer hover:text-[#fbbf24]" : "cursor-default"}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

function ReviewCard({ r }: { r: Review }) {
  return (
    <article className="flex flex-col gap-2 p-5 rounded-2xl bg-[rgb(19_23_31/0.72)] backdrop-blur-sm border border-[var(--border)] min-w-[280px] max-w-[340px] sm:min-w-[320px] sm:max-w-[380px] shrink-0">
      <div className="flex items-center justify-between gap-2">
        <Stars value={r.stars} />
        <time className="text-xs text-[var(--text-dim)]">{fmtDate(r.date)}</time>
      </div>
      <p className="text-sm font-bold brand-text">{r.product}</p>
      <p className="text-sm text-[var(--text)] leading-snug">{r.body}</p>
    </article>
  );
}

export default function ReviewsSlider() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [draft, setDraft] = useState<Review>({ stars: 5, date: "", product: "", body: "" });
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const offsetRef = useRef(0);
  const halfWidthRef = useRef(0);
  const playingRef = useRef(true);

  useEffect(() => { playingRef.current = playing; }, [playing]);

  // Fetch approved reviews from the DB, restore draft from localStorage.
  useEffect(() => {
    let alive = true;
    fetch("/api/reviews", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!alive || !Array.isArray(j?.reviews)) return;
        type ApiReview = { stars: number; body: string; product: string; createdAt: string };
        const mapped: Review[] = (j.reviews as ApiReview[]).map((r) => ({
          stars: r.stars,
          body: r.body,
          product: r.product,
          date: typeof r.createdAt === "string" ? r.createdAt.slice(0, 10) : "",
        }));
        setReviews(mapped);
      })
      .catch(() => {});
    try {
      const rawDraft = localStorage.getItem(DRAFT_KEY);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        if (parsed && typeof parsed === "object") setDraft((d) => ({ ...d, ...parsed }));
      }
    } catch {}
    setHydrated(true);
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch {}
  }, [draft, hydrated]);

  // Marquee loop: JS-driven so we can pause and manually nudge with buttons.
  // The track renders the reviews list twice. The wrap distance is the exact
  // offsetLeft of the Nth card (start of the second copy) — using scrollWidth/2
  // is wrong because of the inter-card gap.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const n = reviews.length;
    if (n === 0) return;

    const measure = () => {
      const cards = track.children;
      const first = cards[0] as HTMLElement | undefined;
      const secondCopyStart = cards[n] as HTMLElement | undefined;
      if (first && secondCopyStart) {
        halfWidthRef.current = secondCopyStart.offsetLeft - first.offsetLeft;
      } else {
        halfWidthRef.current = track.scrollWidth / 3;
      }
      const half = halfWidthRef.current;
      if (half > 0) {
        while (-offsetRef.current >= half) offsetRef.current += half;
        while (-offsetRef.current < 0) offsetRef.current -= half;
        track.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);

    let raf = 0;
    let last = performance.now();
    const speed = 90; // px / second
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (playingRef.current && halfWidthRef.current > 0) {
        let next = offsetRef.current - speed * dt;
        if (-next >= halfWidthRef.current) next += halfWidthRef.current;
        offsetRef.current = next;
        track.style.transform = `translate3d(${next}px, 0, 0)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [reviews.length]);

  function nudge(px: number) {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = "";
    const half = halfWidthRef.current || track.scrollWidth / 3;
    let next = offsetRef.current + px;
    if (half > 0) {
      while (-next >= half) next += half;
      while (-next < 0) next -= half;
    }
    offsetRef.current = next;
    track.style.transform = `translate3d(${next}px, 0, 0)`;
  }

  // Animated nudge for button clicks: pre-shifts to an equivalent position so
  // the animation never crosses a wrap boundary (which would cause an empty
  // edge mid-slide), then wraps invisibly once the animation finishes.
  function nudgeAnimated(px: number) {
    const track = trackRef.current;
    const half = halfWidthRef.current;
    if (!track || !half) return;

    let start = offsetRef.current;
    if (px > 0 && start + px > 0) start -= half;          // going right
    else if (px < 0 && start + px < -half) start += half; // going left

    if (start !== offsetRef.current) {
      track.style.transition = "";
      track.style.transform = `translate3d(${start}px, 0, 0)`;
      // force reflow so the next style update is treated as a transition target
      void track.offsetHeight;
    }

    const end = start + px;
    offsetRef.current = end;
    track.style.transition = "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)";
    track.style.transform = `translate3d(${end}px, 0, 0)`;

    window.setTimeout(() => {
      const t = trackRef.current;
      if (!t) return;
      t.style.transition = "";
      let final = offsetRef.current;
      while (-final >= half) final += half;
      while (-final < 0) final -= half;
      offsetRef.current = final;
      t.style.transform = `translate3d(${final}px, 0, 0)`;
    }, 340);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitMsg(null);
    const product = draft.product.trim();
    const body = draft.body.trim();
    if (!product || !body) {
      setSubmitMsg("Add a product and a review before posting.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product,
          body,
          stars: Math.max(1, Math.min(5, draft.stars || 5)),
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setSubmitMsg(j?.error || `Couldn't post review (${r.status}).`);
        return;
      }
      setDraft({ stars: 5, date: "", product: "", body: "" });
      try { localStorage.removeItem(DRAFT_KEY); } catch {}
      setShowForm(false);
      setSubmitMsg("Thanks — your review is pending review and will appear once approved.");
    } catch {
      setSubmitMsg("Network error. Try again in a moment.");
    } finally {
      setSubmitting(false);
    }
  }

  // Triple the list so when the wrap resets at -copyWidth there's always a
  // full copy already queued behind — no visible gap at the boundary.
  const doubled = reviews.length > 0 ? [...reviews, ...reviews, ...reviews] : [];

  // When only a small number of reviews exist, one copy of the list doesn't
  // span the viewport — the marquee wraps mid-screen and you see big empty
  // gaps. Below this threshold we just render the cards centered, no scroll.
  const STATIC_THRESHOLD = 3;
  const renderStatic = reviews.length > 0 && reviews.length < STATIC_THRESHOLD;

  return (
    <div className="flex flex-col gap-4 items-center w-full">
      {reviews.length === 0 ? (
        <p className="text-center text-[var(--text-muted)] py-8">No reviews yet — be the first.</p>
      ) : renderStatic ? (
        <div className="flex flex-wrap gap-3 sm:gap-4 justify-center w-full py-2">
          {reviews.map((r, i) => (
            <ReviewCard key={`${r.date}-${i}-${r.product}`} r={r} />
          ))}
        </div>
      ) : (
        <>
          <div
            className="relative overflow-hidden"
            style={{
              width: "100vw",
              marginLeft: "calc(50% - 50vw)",
              marginRight: "calc(50% - 50vw)",
              cursor: playing ? "default" : "grab",
              touchAction: playing ? "auto" : "pan-y",
            }}
            onPointerDown={(e) => {
              if (playing) return;
              const el = e.currentTarget;
              el.setPointerCapture(e.pointerId);
              el.style.cursor = "grabbing";
              let lastX = e.clientX;
              const onMove = (ev: PointerEvent) => {
                const dx = ev.clientX - lastX;
                lastX = ev.clientX;
                nudge(dx);
              };
              const onUp = (ev: PointerEvent) => {
                el.releasePointerCapture(ev.pointerId);
                el.style.cursor = "grab";
                el.removeEventListener("pointermove", onMove);
                el.removeEventListener("pointerup", onUp);
                el.removeEventListener("pointercancel", onUp);
              };
              el.addEventListener("pointermove", onMove);
              el.addEventListener("pointerup", onUp);
              el.addEventListener("pointercancel", onUp);
            }}
            onWheel={(e) => {
              if (playing) return;
              // Only intercept horizontal wheel (trackpad two-finger swipe); leave
              // vertical wheel to scroll the page normally.
              if (e.deltaX !== 0) nudge(-e.deltaX);
            }}
          >
            <div
              ref={trackRef}
              className="flex gap-3 sm:gap-4 will-change-transform py-2"
              style={{ width: "max-content" }}
            >
              {doubled.map((r, i) => (
                <ReviewCard key={`${r.date}-${i}-${r.product}`} r={r} />
              ))}
            </div>
          </div>

          {/* Controls — single unified pill */}
          <div className="reviews-ctrl-bar">
            <button
              onClick={() => nudgeAnimated(320)}
              disabled={playing}
              aria-label="Scroll left"
              className="reviews-ctrl-btn"
            >
              <span>prev</span>
            </button>
            <button
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Pause reviews" : "Play reviews"}
              className="reviews-ctrl-btn reviews-ctrl-play"
            >
              <span className="reviews-ctrl-label">{playing ? "pause" : "play"}</span>
            </button>
            <button
              onClick={() => nudgeAnimated(-320)}
              disabled={playing}
              aria-label="Scroll right"
              className="reviews-ctrl-btn"
            >
              <span>next</span>
            </button>
          </div>
        </>
      )}

      {!showForm ? (
        <>
          <button
            onClick={() => { setSubmitMsg(null); setShowForm(true); }}
            className="reviews-leave-btn mt-3"
          >
            <span>leave a review</span>
          </button>
          {submitMsg && <p className="text-xs text-[var(--text-muted)] mt-2">{submitMsg}</p>}
        </>
      ) : (
        <form
          onSubmit={submit}
          className="w-full max-w-[520px] flex flex-col gap-3 p-5 rounded-2xl bg-[rgb(19_23_31/0.72)] border border-[var(--border-2)] mt-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">Rating</span>
            <Stars value={draft.stars} onChange={(v) => setDraft((d) => ({ ...d, stars: v }))} />
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">Product</span>
            <input
              value={draft.product}
              onChange={(e) => setDraft((d) => ({ ...d, product: e.target.value }))}
              placeholder="e.g. Discord Nitro · 1 Month"
              className="px-3 py-2 rounded-lg bg-[var(--bg-3)] border border-[var(--border)] focus:outline-none focus:border-[var(--primary)]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">Your review</span>
            <textarea
              value={draft.body}
              onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
              rows={3}
              placeholder="How was your experience?"
              className="px-3 py-2 rounded-lg bg-[var(--bg-3)] border border-[var(--border)] resize-y focus:outline-none focus:border-[var(--primary)]"
            />
          </label>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn btn-secondary text-sm px-4 py-2"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary text-sm px-4 py-2 disabled:opacity-50"
            >
              {submitting ? "Posting…" : "Post review"}
            </button>
          </div>
          {submitMsg && <p className="text-xs text-[var(--text-muted)]">{submitMsg}</p>}
        </form>
      )}
    </div>
  );
}
