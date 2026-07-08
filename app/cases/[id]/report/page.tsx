import Link from "next/link";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getDict, normalizeLang, LANG_COOKIE } from "@/lib/i18n";
import { verifyAuditChain, verifyDocumentSignature, type AuditRow } from "@/lib/crypto";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/");
  const { id } = await params;
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const t = getDict(lang);
  const tr = t as unknown as Record<string, string>;

  const db = getDb();
  const kase = db.prepare("SELECT * FROM cases WHERE id = ? AND owner_id = ?").get(id, user.id) as
    | Record<string, string | null>
    | undefined;
  if (!kase) notFound();

  const doc = db
    .prepare("SELECT filename, size, sha256_plain, signature, created_at FROM documents WHERE case_id = ?")
    .get(id) as { filename: string; size: number; sha256_plain: string; signature: string; created_at: string };
  const audit = db
    .prepare("SELECT seq, action, actor, details, ts, prev_hash, hash, signature FROM audit_log WHERE case_id = ? ORDER BY seq")
    .all(id) as AuditRow[];
  const approvers = db
    .prepare("SELECT role_label, approved_at FROM approvers WHERE case_id = ?")
    .all(id) as { role_label: string; approved_at: string | null }[];

  const chain = verifyAuditChain(audit, id, kase.dsa_public as string);
  const sigOk = verifyDocumentSignature(doc.sha256_plain, doc.signature, kase.dsa_public as string);
  const now = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";

  return (
    <div className="report-page min-h-screen bg-white text-slate-900">
      <div className="mx-auto max-w-4xl px-8 py-10">
        <div className="no-print mb-6 flex items-center justify-between">
          <Link href={`/cases/${id}`} className="text-sm text-slate-500 hover:text-slate-900">
            ← {t.back}
          </Link>
          <PrintButton label={t.print} />
        </div>

        <header className="border-b-4 border-slate-900 pb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">⚛️ {t.app_name} — {t.report_title}</h1>
              <p className="mt-1 text-sm text-slate-500">{t.app_full}</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 text-sm">
            <div className="flex gap-2"><dt className="font-semibold">{t.case_id}:</dt><dd className="font-mono">{id}</dd></div>
            <div className="flex gap-2"><dt className="font-semibold">{t.report_generated}:</dt><dd>{now}</dd></div>
            <div className="flex gap-2"><dt className="font-semibold">{t.title_label}:</dt><dd>{kase.title}</dd></div>
            <div className="flex gap-2"><dt className="font-semibold">{t.testator}:</dt><dd>{kase.testator_name}</dd></div>
          </dl>
        </header>

        <section className="mt-8">
          <div
            className={`rounded-lg border-2 p-4 text-lg font-semibold ${
              chain.valid && sigOk ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-red-600 bg-red-50 text-red-800"
            }`}
          >
            {chain.valid ? `✓ ${t.chain_valid}` : `✗ ${t.chain_invalid} ${chain.brokenAt}`}
            <div className="mt-1 text-sm font-normal">
              {t.doc_signature}: {sigOk ? `✓ ${t.sig_valid}` : `✗ ${t.sig_invalid}`}
            </div>
          </div>
        </section>

        <section className="mt-8">
          <h2 className="mb-3 border-b border-slate-300 pb-1 text-xl font-bold">{t.crypto_params}</h2>
          <table className="w-full text-sm">
            <tbody>
              {[
                ["Document encryption", "AES-256-GCM (96-bit IV, 128-bit auth tag)"],
                ["Key encapsulation", "ML-KEM-768 — NIST FIPS 203 (post-quantum)"],
                ["Digital signature", "ML-DSA-65 — NIST FIPS 204 (post-quantum)"],
                ["Threshold key sharing", "Shamir Secret Sharing, 3-of-5 (GF(2^8))"],
                ["Audit integrity", "SHA-256 hash chain + per-entry ML-DSA-65 signature"],
                ["Opening policy", "2-of-3 multi-party approval (notary / attorney / court)"],
              ].map(([k, v]) => (
                <tr key={k} className="border-b border-slate-200">
                  <td className="py-1.5 pr-4 font-semibold">{k}</td>
                  <td className="py-1.5 font-mono text-xs">{v}</td>
                </tr>
              ))}
              <tr className="border-b border-slate-200">
                <td className="py-1.5 pr-4 font-semibold">{t.doc_sha256}</td>
                <td className="break-all py-1.5 font-mono text-xs">{doc.sha256_plain}</td>
              </tr>
              <tr>
                <td className="py-1.5 pr-4 font-semibold">ML-DSA-65 public key (b64, ilk 64)</td>
                <td className="break-all py-1.5 font-mono text-xs">{(kase.dsa_public as string).slice(0, 64)}…</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="mt-8">
          <h2 className="mb-3 border-b border-slate-300 pb-1 text-xl font-bold">{t.approvers}</h2>
          <table className="w-full text-sm">
            <tbody>
              {approvers.map((a, i) => (
                <tr key={i} className="border-b border-slate-200">
                  <td className="py-1.5 font-semibold">{tr[a.role_label] ?? a.role_label}</td>
                  <td className="py-1.5">{a.approved_at ? `✓ ${a.approved_at}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="mt-8">
          <h2 className="mb-3 border-b border-slate-300 pb-1 text-xl font-bold">{t.audit_log}</h2>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b-2 border-slate-400 text-left">
                <th className="py-1.5 pr-2">#</th>
                <th className="py-1.5 pr-2">{t.action}</th>
                <th className="py-1.5 pr-2">{t.actor}</th>
                <th className="py-1.5 pr-2">{t.time}</th>
                <th className="py-1.5">{t.hash}</th>
              </tr>
            </thead>
            <tbody>
              {audit.map((a) => (
                <tr key={a.seq} className="border-b border-slate-200 align-top">
                  <td className="py-1.5 pr-2 font-mono">{a.seq}</td>
                  <td className="py-1.5 pr-2 font-semibold">{a.action}</td>
                  <td className="py-1.5 pr-2">{a.actor}</td>
                  <td className="py-1.5 pr-2 whitespace-nowrap">{a.ts.replace("T", " ").slice(0, 19)}</td>
                  <td className="break-all py-1.5 font-mono">{a.hash.slice(0, 32)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <footer className="mt-10 border-t border-slate-300 pt-4 text-center text-xs text-slate-500">
          {t.kgmp_footer} · KVKK m.12 / GDPR Art. 32
        </footer>
      </div>
    </div>
  );
}
