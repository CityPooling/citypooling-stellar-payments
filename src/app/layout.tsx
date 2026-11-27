import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { DemoShell } from "@/components/shell/demo-shell";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CityPooling × Stellar — demo",
  description: "Demo de pagos con escrow y disputas sobre Stellar para CityPooling",
  icons: { icon: "/brand/Logo_Solo.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FFFFFF",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${inter.variable} h-full`}>
      <body className="h-full">
        <DemoShell>{children}</DemoShell>
      </body>
    </html>
  );
}
