"use client";

import { createContext, useContext, useEffect, useState } from "react";

type Ctx = {
  enabled: boolean;
  toggle: () => void;
  set: (v: boolean) => void;
  available: boolean; // true only when NEXT_PUBLIC_TEST_MODE_AVAILABLE === "1" (localhost)
};

const TestModeCtx = createContext<Ctx | null>(null);
const STORAGE_KEY = "deathbed.testMode";

export function TestModeProvider({
  available,
  children,
}: {
  available: boolean;
  children: React.ReactNode;
}) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (!available) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === "1") setEnabled(true);
    } catch {}
  }, [available]);

  const set = (v: boolean) => {
    if (!available) return;
    setEnabled(v);
    try { localStorage.setItem(STORAGE_KEY, v ? "1" : "0"); } catch {}
  };

  return (
    <TestModeCtx.Provider value={{ enabled: available && enabled, toggle: () => set(!enabled), set, available }}>
      {children}
    </TestModeCtx.Provider>
  );
}

export function useTestMode(): Ctx {
  const v = useContext(TestModeCtx);
  // Soft fallback so non-provider callers don't crash (e.g. SSR boundary).
  return v ?? { enabled: false, toggle: () => {}, set: () => {}, available: false };
}
