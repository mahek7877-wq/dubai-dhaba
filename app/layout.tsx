import type { Metadata, Viewport } from "next";
import "./globals.css";
import { DevBar } from "@/components/DevBar";
import { ToastProvider } from "@/components/ui/Toast";

export const metadata: Metadata = {
  title: "Dubai Dhaba — Scan, Order & Pay | Ravet, Pune",
  description: "Royal Arabian Mandi & Dhaba. Order from your table, track live, pay by UPI. Ravet BRT Road, Pune.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#073B2C",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">
        <ToastProvider>
          <DevBar />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
