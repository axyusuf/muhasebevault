"use client";

import { useRouter } from "next/navigation";

export default function LangToggle({ lang }: { lang: "tr" | "en" }) {
  const router = useRouter();
  const other = lang === "tr" ? "en" : "tr";
  return (
    <button
      onClick={() => {
        document.cookie = `mvault_lang=${other}; path=/; max-age=${365 * 24 * 3600}`;
        router.refresh();
      }}
      className="no-print rounded-md border border-slate-600 px-3 py-1 text-sm text-slate-300 hover:border-amber-400 hover:text-amber-300 transition-colors"
      title={other === "en" ? "Switch to English" : "Türkçe'ye geç"}
    >
      {other.toUpperCase()}
    </button>
  );
}
