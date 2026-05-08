import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, DotGothic16 } from "next/font/google";
import Header from "@/components/Header";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const dotGothic = DotGothic16({
  variable: "--font-dot-gothic",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Satta Nixons | チーム管理",
  description:
    "草野球チーム Satta Nixons (東京・スカイツリーグ所属) のチーム管理サイト",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Satta Nixons",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: "/logo.jpg",
    apple: "/logo.jpg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a1f44",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} ${dotGothic.variable} h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col bg-[var(--pawapro-cream)]">
        <Header />
        <div className="flex-1">{children}</div>
        <footer className="text-center text-sm text-zinc-500 py-6 border-t border-zinc-200 mt-8">
          Satta Nixons / 東京・スカイツリーグ
        </footer>
      </body>
    </html>
  );
}
