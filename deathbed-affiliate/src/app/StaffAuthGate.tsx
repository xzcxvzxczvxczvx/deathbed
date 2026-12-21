"use client";

import { useEffect, useState } from "react";

// Blocking modal until the staff_account cookie identifies an active
// affiliate. /api/staff/whoami is the source of truth — it requires
// role='affiliate' and a linked affiliates row, so anyone with a
// staff/admin/owner number is rejected here.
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

  function onChange(v: string) {
    const clean = v.replace(/\D/g, "").slice(0, 16);
    const formatted = clean.match(/.{1,4}/g)?.join(" ") ?? clean;
    setNumber(formatted);
    if (err) setErr(null);
  }

  if (staff === "loading") {
    return (
      <div className="fixed inset-0 z-[9999] bg-zinc-950 flex items-center justify-center text-sm text-zinc-500">
        …
      </div>
    );
  }

  if (!staff) {
    return (
      <>
        <div aria-hidden className="pointer-events-none select-none blur-sm opacity-40">{children}</div>
        <div className="fixed inset-0 z-[9999] bg-zinc-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={(e) => { e.preventDefault(); submit(); }}
            className="w-full max-w-md p-6 flex flex-col gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl"
          >
            <h2 className="text-lg font-bold">affiliate sign-in</h2>
            <input
              autoFocus
              autoComplete="off"
              spellCheck={false}
              inputMode="numeric"
              value={number}
              onChange={(e) => onChange(e.target.value)}
              placeholder="0000 0000 0000 0000"
              disabled={busy}
              className="px-3 py-3 rounded-md bg-zinc-950 border border-zinc-800 text-base font-mono tracking-widest text-center focus:outline-none focus:border-zinc-600"
            />
            {err && <p className="text-xs text-red-400">{err}</p>}
            <button
              type="submit"
              disabled={busy || number.replace(/\D/g, "").length !== 16}
              className="px-4 py-2.5 rounded-md bg-zinc-100 text-zinc-900 font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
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
