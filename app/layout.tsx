import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: { default: "Cloud Console", template: "%s · Cloud Console" },
  description: "Connect Google accounts, enable APIs, and manage keys and OAuth clients in one place.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="relative z-0 font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
