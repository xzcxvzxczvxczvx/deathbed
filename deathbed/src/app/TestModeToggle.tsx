"use client";

import { useTestMode } from "./TestModeContext";

export default function TestModeToggle() {
  const { enabled, toggle, available } = useTestMode();
  if (!available) return null;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Test mode ${enabled ? "on" : "off"}`}
      className="fixed bottom-6 left-6 z-50 px-3 py-2 rounded-full text-xs font-bold uppercase tracking-wider border shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur cursor-pointer"
      style={{
        background: enabled ? "rgba(251, 191, 36, 0.15)" : "rgba(19, 23, 31, 0.85)",
        borderColor: enabled ? "rgba(251, 191, 36, 0.6)" : "var(--border-2)",
        color: enabled ? "#fbbf24" : "var(--text-muted)",
      }}
    >
      {enabled ? "🧪 Test mode: ON" : "🧪 Test mode: off"}
    </button>
  );
}
