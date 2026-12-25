import type { Metadata, Viewport } from "next";
import {
  Inter,
  Newsreader,
  Noto_Serif_Bengali,
  Noto_Serif_Devanagari,
  Noto_Serif_Tamil,
  Tiro_Devanagari_Sanskrit,
} from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

const tiroSanskrit = Tiro_Devanagari_Sanskrit({
  subsets: ["devanagari"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-tiro-sanskrit",
});

const notoDevanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600"],
  variable: "--font-noto-devanagari",
});

const notoTamil = Noto_Serif_Tamil({
  subsets: ["tamil"],
  weight: ["400", "500", "600"],
  variable: "--font-noto-tamil",
});

const notoBengali = Noto_Serif_Bengali({
  subsets: ["bengali"],
  weight: ["400", "500", "600"],
  variable: "--font-noto-bengali",
});

export const metadata: Metadata = {
  title: "Vellum — Read More & Remember",
  description:
    "Editorial reading and memory-retention PWA for global books, research papers, regional Indian classics, and Sanskrit literature.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Vellum",
  },
};

export const viewport: Viewport = {
  themeColor: "#1D4D4F",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${inter.variable} ${tiroSanskrit.variable} ${notoDevanagari.variable} ${notoTamil.variable} ${notoBengali.variable}`}
    >
      <body>
        <div className="app-stage">
          <div className="phone-frame">{children}</div>
        </div>
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator){window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js').catch(()=>{});});}`,
          }}
        />
      </body>
    </html>
  );
}
