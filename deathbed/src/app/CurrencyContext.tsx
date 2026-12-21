"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type CurrencyCode =
  | "USD" | "EUR" | "GBP" | "CAD" | "AUD" | "JPY" | "INR"
  | "BRL" | "MXN" | "CHF" | "CNY" | "KRW" | "ZAR" | "SGD"
  | "NZD" | "SEK" | "NOK" | "DKK" | "PLN" | "TRY" | "AED";

type CurrencyDef = {
  code: CurrencyCode;
  name: string;
  symbol: string;
  rate: number;       // units per 1 USD
  locale?: string;
};

// Rates are approximate snapshots. For a production setup, fetch from an FX
// API (e.g. exchangerate.host, openexchangerates.org) and cache nightly.
export const CURRENCIES: CurrencyDef[] = [
  { code: "USD", name: "US Dollar",          symbol: "$",   rate: 1.00,    locale: "en-US" },
  { code: "EUR", name: "Euro",               symbol: "€",   rate: 0.92,    locale: "de-DE" },
  { code: "GBP", name: "British Pound",      symbol: "£",   rate: 0.79,    locale: "en-GB" },
  { code: "CAD", name: "Canadian Dollar",    symbol: "C$",  rate: 1.37,    locale: "en-CA" },
  { code: "AUD", name: "Australian Dollar",  symbol: "A$",  rate: 1.51,    locale: "en-AU" },
  { code: "NZD", name: "New Zealand Dollar", symbol: "NZ$", rate: 1.64,    locale: "en-NZ" },
  { code: "CHF", name: "Swiss Franc",        symbol: "Fr",  rate: 0.88,    locale: "de-CH" },
  { code: "JPY", name: "Japanese Yen",       symbol: "¥",   rate: 149.5,   locale: "ja-JP" },
  { code: "CNY", name: "Chinese Yuan",       symbol: "¥",   rate: 7.24,    locale: "zh-CN" },
  { code: "KRW", name: "South Korean Won",   symbol: "₩",   rate: 1330,    locale: "ko-KR" },
  { code: "SGD", name: "Singapore Dollar",   symbol: "S$",  rate: 1.34,    locale: "en-SG" },
  { code: "INR", name: "Indian Rupee",       symbol: "₹",   rate: 83.2,    locale: "en-IN" },
  { code: "AED", name: "UAE Dirham",         symbol: "د.إ", rate: 3.67,    locale: "ar-AE" },
  { code: "ZAR", name: "South African Rand", symbol: "R",   rate: 18.5,    locale: "en-ZA" },
  { code: "BRL", name: "Brazilian Real",     symbol: "R$",  rate: 4.96,    locale: "pt-BR" },
  { code: "MXN", name: "Mexican Peso",       symbol: "$",   rate: 16.9,    locale: "es-MX" },
  { code: "TRY", name: "Turkish Lira",       symbol: "₺",   rate: 28.5,    locale: "tr-TR" },
  { code: "PLN", name: "Polish Złoty",       symbol: "zł",  rate: 4.02,    locale: "pl-PL" },
  { code: "SEK", name: "Swedish Krona",      symbol: "kr",  rate: 10.4,    locale: "sv-SE" },
  { code: "NOK", name: "Norwegian Krone",    symbol: "kr",  rate: 10.7,    locale: "nb-NO" },
  { code: "DKK", name: "Danish Krone",       symbol: "kr",  rate: 6.86,    locale: "da-DK" },
];

const STORAGE_KEY = "deathbed.currency";

type Ctx = {
  code: CurrencyCode;
  set: (c: CurrencyCode) => void;
  current: CurrencyDef;
  format: (usdAmount: number) => string;
};

const CurrencyCtx = createContext<Ctx | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [code, setCode] = useState<CurrencyCode>("USD");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && CURRENCIES.some((c) => c.code === saved)) {
        setCode(saved as CurrencyCode);
      }
    } catch {}
  }, []);

  const set = (c: CurrencyCode) => {
    setCode(c);
    try { localStorage.setItem(STORAGE_KEY, c); } catch {}
  };

  const value = useMemo<Ctx>(() => {
    const current = CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
    const format = (usd: number) => {
      const amount = usd * current.rate;
      try {
        return new Intl.NumberFormat(current.locale, {
          style: "currency",
          currency: current.code,
          maximumFractionDigits: current.code === "JPY" || current.code === "KRW" ? 0 : 2,
        }).format(amount);
      } catch {
        return `${current.symbol}${amount.toFixed(2)}`;
      }
    };
    return { code, set, current, format };
  }, [code]);

  return <CurrencyCtx.Provider value={value}>{children}</CurrencyCtx.Provider>;
}

export function useCurrency(): Ctx {
  const v = useContext(CurrencyCtx);
  if (!v) throw new Error("useCurrency must be used inside <CurrencyProvider>");
  return v;
}
