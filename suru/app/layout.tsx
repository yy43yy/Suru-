import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import HeaderNav from "./header-nav";
import "./globals.css";

import Link from "next/link";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Training log — Suru",
  description: "Your own running journal. Log your runs, find your rhythm, and see every effort add up.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <Link href="/" className="site-brand" aria-label="Suru home">
              <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <path d="M7 23C7 13 25 19 25 9M7 23l5-1M25 9l-5 1" />
                <circle cx="7" cy="8" r="2" />
                <circle cx="25" cy="24" r="2" />
              </svg>
              suru<span aria-hidden="true">.</span>
            </Link>
            <nav className="site-nav" aria-label="Main navigation">
              <Suspense fallback={<>
                <Link href="/">Training log</Link>
                <Link href="/calendar">Calendar</Link>
                <Link href="/checkin">Daily check-in</Link>
                <Link href="/workouts">Workouts</Link>
                <Link href="/training-plans">Plans</Link>
                <Link href="/chat">Chat</Link>
              </>}>
                <HeaderNav />
              </Suspense>
            </nav>
          </div>
        </header>

        {children}
      </body>
    </html>
  );
}
