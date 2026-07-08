import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LANG_COOKIE, normalizeLang } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "MuhasebeVault · Kuantum-Dirençli Mali Arşiv Kasası",
  description:
    "NIST onaylı post-kuantum kriptografi ile e-defter, fatura ve beyanname arşivi mühürleme, eşik anahtar paylaşımı ve çok taraflı açılış.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  return (
    <html lang={lang}>
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
