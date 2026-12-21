import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { CartProvider } from "./cart/CartContext";
import CartOverlay from "./cart/CartOverlay";
import { CurrencyProvider } from "./CurrencyContext";
import CurrencySwitcher from "./CurrencySwitcher";
import { TestModeProvider } from "./TestModeContext";
import TestModeToggle from "./TestModeToggle";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800", "900"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://deathbed.cc"),
  title: "deathbed",
};

export const viewport: Viewport = {
  themeColor: "#dc2626",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const testModeAvailable = process.env.NODE_ENV !== "production";
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var path=location.pathname;var isHome=path==='/'||path==='/products';var isAnchor=['/terms-of-service','/privacy-policy','/refund-policy'].indexOf(path)!==-1;var hasScroll=sessionStorage.getItem('shopScrollY')!==null;var hasCat=localStorage.getItem('shopCat')!==null;if((isHome&&(hasScroll||hasCat))||isAnchor){document.documentElement.style.visibility='hidden';document.documentElement.style.scrollBehavior='auto';}}catch(e){}})();`,
          }}
        />
      </head>
      <body className={inter.className}>
        <TestModeProvider available={testModeAvailable}>
          <CurrencyProvider>
            <CartProvider>
              {children}
              <CartOverlay />
              <CurrencySwitcher />
              <TestModeToggle />
            </CartProvider>
          </CurrencyProvider>
        </TestModeProvider>
      </body>
    </html>
  );
}
