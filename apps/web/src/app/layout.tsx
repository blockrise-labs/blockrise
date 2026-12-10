import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Kode_Mono } from "next/font/google";
import "lenis/dist/lenis.css";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Spotlight } from "@/components/spotlight";
import { SmoothScroll } from "@/components/smooth-scroll";
import { SpaceBackdrop } from "@/components/space-backdrop";
import { themeScript } from "@/components/theme-toggle";
import { SITE_URL, IS_TESTNET } from "@/lib/network";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });
const display = Kode_Mono({ subsets: ["latin"], variable: "--font-display-face", display: "swap", weight: ["500", "700"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `Blockrise${IS_TESTNET ? " Testnet" : ""} · Born on Bitcoin. Built to rise.`, template: "%s · Blockrise" },
  description: "Launch Bitcoin Runes. Trade reserve-backed markets on Robinhood Chain.",
  openGraph: { title: "Blockrise · Born on Bitcoin. Built to rise.", description: "Launch Bitcoin Runes. Trade reserve-backed markets on Robinhood Chain.", images: ["/og.jpg"], type: "website" },
  twitter: { card: "summary_large_image", site: "@BlockRiseTech", images: ["/og.jpg"] },
  icons: { icon: "/icon.svg", apple: "/logo-512.jpg" },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0b0a09" }, { media: "(prefers-color-scheme: light)", color: "#efe8d8" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${geist.variable} ${mono.variable} ${display.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans">
        <Providers>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
            Skip to content
          </a>
          <SpaceBackdrop />
          <Header />
          <Spotlight />
          <SmoothScroll />
          <main id="main" className="overflow-x-clip">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
