import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif, Pacifico } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const pacifico = Pacifico({
  variable: "--font-script",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Duocore StayOS — Multi-Hotel Management & Front-Desk SaaS",
  description:
    "Fast, production-grade hotel check-in, check-out, GST billing, and multi-property admin reports built to scale from 5 to 100+ hotels.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} ${pacifico.variable} h-full scroll-smooth antialiased`}
    >
      <body className="min-h-full bg-[#fafaf8] font-sans text-[#121312] flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
