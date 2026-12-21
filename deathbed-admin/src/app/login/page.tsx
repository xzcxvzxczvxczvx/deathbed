"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";

function LoginForm() {
  const params = useSearchParams();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw }),
    });
    if (r.ok) {
      window.location.href = params.get("next") || "/";
    } else {
      setErr("Wrong password");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="w-full max-w-sm flex flex-col gap-4 p-8 bg-zinc-900 border border-zinc-800 rounded-2xl">
      <h1 className="text-2xl font-bold">deathbed admin</h1>
      <p className="text-sm text-zinc-400">Enter admin password to continue.</p>
      <input
        type="password"
        value={pw}
        onChange={(e) => setPw(e.target.value)}
        placeholder="password"
        autoFocus
        className="px-4 py-3 rounded-lg bg-zinc-800 border border-zinc-700 focus:outline-none focus:border-zinc-500"
      />
      <button
        type="submit"
        disabled={busy}
        className="px-4 py-3 rounded-lg bg-zinc-100 text-zinc-900 font-semibold disabled:opacity-50"
      >
        {busy ? "Checking..." : "Sign in"}
      </button>
      {err && <p className="text-sm text-red-400">{err}</p>}
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-100 p-4">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
