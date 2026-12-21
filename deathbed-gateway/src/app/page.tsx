"use client";

type Panel = {
  name: string;
  description: string;
  port: number;
  accent: string;
  disabled?: boolean;
};

const panels: Panel[] = [
  { name: "Admin", description: "Orders, fulfillment, and store management", port: 3111, accent: "text-amber-400" },
  { name: "Website", description: "Public storefront", port: 3101, accent: "text-sky-400" },
  { name: "Work", description: "Work portal", port: 3116, accent: "text-emerald-400" },
  { name: "Records", description: "Coming soon", port: 0, accent: "text-rose-400", disabled: true },
];

function open(p: Panel) {
  if (p.disabled) return;
  // Embedded in the showroom: ask the parent to switch to this child tile.
  if (typeof window !== "undefined" && window.parent !== window) {
    window.parent.postMessage({ type: "gwnav", port: p.port }, "*");
  } else {
    window.location.href = `http://localhost:${p.port}/`;
  }
}

export default function Home() {
  return (
    <main className="flex-1 flex flex-col">
      <header className="border-b border-zinc-800 px-6 py-4">
        <h1 className="text-xl font-semibold tracking-tight">Deathbed Gateway</h1>
      </header>
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-2 gap-4">
          {panels.map((p) => {
            const cardClass =
              "bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col gap-2 transition text-left";
            const interactive = p.disabled
              ? "opacity-50 cursor-not-allowed"
              : "hover:border-zinc-600 hover:bg-zinc-800/60";
            return (
              <button
                key={p.name}
                type="button"
                disabled={p.disabled}
                onClick={() => open(p)}
                className={`${cardClass} ${interactive}`}
              >
                <span className={`text-xs uppercase tracking-wider ${p.accent}`}>
                  {p.disabled ? "Unavailable" : "Open"}
                </span>
                <span className="text-2xl font-semibold">{p.name}</span>
                <span className="text-sm text-zinc-400">{p.description}</span>
              </button>
            );
          })}
        </div>
      </div>
      <footer className="border-t border-zinc-800 px-6 py-3 text-xs text-zinc-500">
        deathbed.cc
      </footer>
    </main>
  );
}
