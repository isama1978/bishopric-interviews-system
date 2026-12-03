import type { Metadata, Viewport } from "next";
import { Open_Sans } from "next/font/google";
import { messages } from "@/shared/messages/messages.es";
import "./globals.css";

/** Open Sans es la tipografía del sitio de la Iglesia. Next la descarga al compilar y la sirve desde el propio dominio. */
const openSans = Open_Sans({ subsets: ["latin"], variable: "--font-open-sans", display: "swap" });

const BRAND_COLOR = "#007da5";

export const metadata: Metadata = {
  title: { default: messages.app.name, template: `%s · ${messages.app.name}` },
  // Es un sistema privado: ningún buscador debe indexar ninguna de sus páginas.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: BRAND_COLOR,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={openSans.variable}>
      <body className="min-h-dvh bg-surface text-body">{children}</body>
    </html>
  );
}
