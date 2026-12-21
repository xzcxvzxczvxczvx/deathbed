import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "deathbed sheets",
  description: "Sheets",
  robots: "noindex, nofollow",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full flex flex-col bg-zinc-950 text-zinc-100">{children}</body>
    </html>
  );
}
