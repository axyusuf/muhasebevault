"use client";

import { useState } from "react";
import Link from "next/link";
import { getDict, type Lang } from "@/lib/i18n";
import PrintButton from "./PrintButton";

interface Heir {
  fullName: string;
  relation: string;
  email: string;
  sharePercent: string;
}

interface SealOutcome {
  caseId: string;
  approvalCodes: { role: string; code: string }[];
  shareFingerprints: { custodian: string; idx: number; fingerprint: string }[];
  sha256: string;
}

export default function NewCaseForm({ lang }: { lang: Lang }) {
  const t = getDict(lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<SealOutcome | null>(null);
  const [title, setTitle] = useState("");
  const [testator, setTestator] = useState("");
  const [notes, setNotes] = useState("");
  const [willText, setWillText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [heirs, setHeirs] = useState<Heir[]>([{ fullName: "", relation: "", email: "", sharePercent: "" }]);

  const input =
    "w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none";

  const roleLabel = (key: string) => (t as unknown as Record<string, string>)[key] ?? key;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.set("title", title);
      fd.set("testatorName", testator);
      fd.set("notes", notes);
      fd.set(
        "heirs",
        JSON.stringify(
          heirs
            .filter((h) => h.fullName.trim())
            .map((h) => ({
              fullName: h.fullName,
              relation: h.relation,
              email: h.email,
              sharePercent: h.sharePercent ? Number(h.sharePercent) : undefined,
            }))
        )
      );
      fd.set("willText", willText);
      if (file) fd.set("file", file);
      const res = await fetch("/api/cases", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(t.error_generic + (data.error ? ` (${data.error})` : ""));
        return;
      }
      setDone(data);
      window.scrollTo(0, 0);
    } catch {
      setError(t.error_generic);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-6">
          <h2 className="text-2xl font-bold text-emerald-300">✓ {t.seal_done_title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-amber-200">⚠ {t.seal_warning}</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h3 className="mb-4 font-semibold text-slate-200">{t.approvers}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {done.approvalCodes.map((a) => (
              <div key={a.role} className="rounded-xl border border-amber-500/30 bg-slate-950 p-4 text-center">
                <div className="text-xs uppercase tracking-wide text-slate-400">{roleLabel(a.role)}</div>
                <div className="mt-2 font-mono text-lg font-bold text-amber-300">{a.code}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h3 className="mb-4 font-semibold text-slate-200">{t.custodians}</h3>
          <table className="w-full text-sm">
            <tbody>
              {done.shareFingerprints.map((s) => (
                <tr key={s.idx} className="border-b border-slate-800 last:border-0">
                  <td className="py-2 text-slate-400">#{s.idx}</td>
                  <td className="py-2">{roleLabel(s.custodian)}</td>
                  <td className="py-2 text-right font-mono text-xs text-slate-500">
                    {t.fingerprint}: {s.fingerprint}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 font-mono text-xs text-slate-500">SHA-256: {done.sha256}</p>
        </div>

        <div className="flex gap-3">
          <PrintButton label={t.print} dark />
          <Link
            href={`/cases/${done.caseId}`}
            className="rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            {t.go_to_case} →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
        <input className={input} placeholder={t.title_label} value={title} onChange={(e) => setTitle(e.target.value)} required />
        <input className={input} placeholder={t.testator} value={testator} onChange={(e) => setTestator(e.target.value)} required />
        <input className={input} placeholder={t.notes} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h3 className="mb-4 font-semibold text-slate-200">{t.heirs}</h3>
        <div className="space-y-3">
          {heirs.map((h, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[2fr_1fr_2fr_1fr_auto]">
              <input className={input} placeholder={t.heir_name} value={h.fullName}
                onChange={(e) => setHeirs(heirs.map((x, j) => (j === i ? { ...x, fullName: e.target.value } : x)))} />
              <input className={input} placeholder={t.relation} value={h.relation}
                onChange={(e) => setHeirs(heirs.map((x, j) => (j === i ? { ...x, relation: e.target.value } : x)))} />
              <input className={input} type="email" placeholder={t.email} value={h.email}
                onChange={(e) => setHeirs(heirs.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} />
              <input className={input} type="number" min="0" max="100" placeholder={t.share_pct} value={h.sharePercent}
                onChange={(e) => setHeirs(heirs.map((x, j) => (j === i ? { ...x, sharePercent: e.target.value } : x)))} />
              <button type="button" title={t.remove}
                onClick={() => setHeirs(heirs.filter((_, j) => j !== i))}
                className="rounded-lg border border-slate-700 px-3 text-slate-400 hover:border-red-400 hover:text-red-300">
                ✕
              </button>
            </div>
          ))}
        </div>
        <button type="button"
          onClick={() => setHeirs([...heirs, { fullName: "", relation: "", email: "", sharePercent: "" }])}
          className="mt-3 rounded-md border border-slate-600 px-3 py-1.5 text-sm text-slate-300 hover:border-amber-400 hover:text-amber-300">
          + {t.add_heir}
        </button>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-3">
        <h3 className="font-semibold text-slate-200">{t.will_content}</h3>
        <textarea className={input + " min-h-40"} placeholder={t.will_text_ph} value={willText}
          onChange={(e) => setWillText(e.target.value)} />
        <div className="text-sm text-slate-400">
          {t.or_upload}
          <input type="file" accept=".pdf,.docx,.doc,.txt" className="mt-2 block text-sm text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-slate-700 file:px-3 file:py-1.5 file:text-slate-200"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      <button disabled={busy}
        className="w-full rounded-lg bg-amber-500 py-3 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60 transition-colors">
        {busy ? t.sealing : `🔒 ${t.seal_case}`}
      </button>
    </form>
  );
}
