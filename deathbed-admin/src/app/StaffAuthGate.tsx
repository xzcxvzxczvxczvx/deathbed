"use client";

import { useEffect, useState } from "react";

// Renders a blocking modal on top of every admin page until the
// staff_account cookie identifies a real, active staff member. Calls
// /api/staff/whoami on mount to decide; if no staff is signed in the
// modal stays up and we never reveal the page content.
export default function StaffAuthGate({ children }: { children: React.ReactNode }) {
  const [staff, setStaff] = useState<{ name: string; role: string } | null | "loading">("loading");
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function refresh() {
    try {
      const r = await fetch("/api/staff/whoami", { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        setStaff(j.staff);
        return;
      }
    } catch {}
    setStaff(null);
  }
  useEffect(() => { refresh(); }, []);

  async function submit() {
    const raw = number.replace(/\D/g, "");
    if (raw.length !== 16) { setErr("Invalid code."); return; }
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber: raw }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Login failed."); return; }
      setStaff(j.staff);
      setNumber("");
    } catch {
      setErr("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  // Format input as 4-4-4-4 groups while typing.
  function onChange(v: string) {
    const clean = v.replace(/\D/g, "").slice(0, 16);
    const formatted = clean.match(/.{1,4}/g)?.join(" ") ?? clean;
    setNumber(formatted);
    if (err) setErr(null);
  }

  if (staff === "loading") {
    return (
      <div className="fixed inset-0 z-[9999] bg-[var(--bg)] flex items-center justify-center text-sm text-[var(--text-dim)]">
        …
      </div>
    );
  }

  if (!staff) {
    return (
      <>
        {/* Render children behind the modal but inert (pointer-events / aria) */}
        <div aria-hidden className="pointer-events-none select-none blur-sm opacity-40">{children}</div>
        <div className="fixed inset-0 z-[9999] bg-[var(--bg)]/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={(e) => { e.preventDefault(); submit(); }}
            className="w-full max-w-md panel p-6 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-bold">eoifjeaofj</h2>
            </div>
            <input
              autoFocus
              autoComplete="off"
              spellCheck={false}
              inputMode="numeric"
              value={number}
              onChange={(e) => onChange(e.target.value)}
              placeholder="feoijafeo"
              disabled={busy}
              className="px-3 py-3 rounded-md bg-[var(--bg)] border border-[var(--border)] text-base font-mono tracking-widest text-center focus:outline-none focus:border-[var(--primary)]/60"
            />
            {err && <p className="text-xs text-[#f87171]">{err}</p>}
            <button
              type="submit"
              disabled={busy || number.replace(/\D/g, "").length !== 16}
              className="btn btn-primary py-2.5 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {busy ? "Checking…" : "Continue"}
            </button>
          </form>
        </div>
      </>
    );
  }

  return <>{children}</>;
}
