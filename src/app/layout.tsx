import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });

export const metadata: Metadata = {
  title: "AGS · Interventi",
  description: "Rapportini di intervento dei tecnici AGS MEDIA",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#1d3fb5", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className={figtree.variable}>
      <body>{children}</body>
    </html>
  );
}
