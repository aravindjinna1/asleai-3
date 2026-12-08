import type { Metadata } from "next";
import Script from "next/script";
import {
  DM_Sans,
  Fraunces,
  JetBrains_Mono,
  Manrope,
  Plus_Jakarta_Sans
} from "next/font/google";
import "@/client/styles/globals.css";
import { ElectronWindowBar } from "@/client/components/ElectronWindowBar";
import { QueryProvider } from "@/client/components/QueryProvider";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display"
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body"
});

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-landing-display"
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-landing-body"
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono"
});

export const metadata: Metadata = {
  title: "Quick Round AI",
  description:
    "Real-time technical interview assistant powered by streaming LLM APIs, live speaker transcription, and stealth screen analysis.",
  icons: {
    icon: "/assets/aistudio/QuickRoundAi_logo_de24902e.png",
    shortcut: "/assets/aistudio/QuickRoundAi_logo_de24902e.png",
    apple: "/assets/aistudio/QuickRoundAi_logo_de24902e.png"
  },
  openGraph: {
    title: "Quick Round AI",
    description:
      "Real-time technical interview assistant powered by streaming LLM APIs, live speaker transcription, and stealth screen analysis."
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${dmSans.variable} ${fraunces.variable} ${manrope.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#090e1a] text-[#eef2fb] antialiased"
      >
        <QueryProvider>
          <ElectronWindowBar />
          {children}
        </QueryProvider>
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
