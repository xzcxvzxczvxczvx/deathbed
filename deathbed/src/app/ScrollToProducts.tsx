"use client";

import { useLayoutEffect } from "react";

// Exact scroll-position restoration is handled by an inline script in layout.tsx.
// This component only handles the "Back to shop" link case (hash navigation from
// product page when no saved scroll position exists).
const PATH_TO_ID: Record<string, string> = {
  "/terms-of-service": "terms",
  "/privacy-policy": "privacy",
  "/refund-policy": "refunds",
};

export default function ScrollToProducts() {
  useLayoutEffect(() => {
    const path = window.location.pathname;
    const targetId = PATH_TO_ID[path];
    if (targetId) {
      const scroll = () => {
        const el = document.getElementById(targetId);
        if (el) el.scrollIntoView({ behavior: "auto", block: "start" });
      };
      scroll();
      requestAnimationFrame(() => {
        scroll();
        document.documentElement.style.visibility = "";
      });
      return;
    }
    if (window.location.hash !== "#products") return;
    const scroll = () => {
      const el = document.getElementById("products");
      if (el) el.scrollIntoView({ behavior: "auto", block: "start" });
    };
    scroll();
    requestAnimationFrame(scroll);
    window.history.replaceState(null, "", "/");
  }, []);
  return null;
}
