"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDict, type Lang } from "@/lib/i18n";

export default function OpenPanel({ lang, caseId }: { lang: Lang; caseId: string }) {
  const t = getDict(lang);
  const router = useRouter();
  const [c1, setC1] = useState("");
  const [c2, setC2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const input =
    "w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-2.5 font-mono text-amber-300 placeholder-slate-600 focus:border-amber-400 focus:outline-none uppercase";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/cases/${caseId}/open`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codes: [c1, c2] }),
      });
      if (res.ok) {
        router.refresh();
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error === "invalid_codes" ? t.error_codes : `${t.open_failed} (${data.error ?? res.status})`);
    } catch {
      setError(t.open_failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-slate-900/60 p-6">
      <h3 className="font-semibold text-amber-300">🔓 {t.open_case}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">{t.open_desc}</p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <input className={input} placeholder={`${t.code1} (NTR-… / AVK-… / MHK-…)`} value={c1} onChange={(e) => setC1(e.target.value)} required />
        <input className={input} placeholder={t.code2} value={c2} onChange={(e) => setC2(e.target.value)} required />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button disabled={busy}
          className="w-full rounded-lg bg-amber-500 py-2.5 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60 transition-colors">
          {busy ? t.opening : t.open_case}
        </button>
      </form>
    </div>
  );
}
