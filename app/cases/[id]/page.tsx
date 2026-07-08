import Link from "next/link";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getDict, normalizeLang, LANG_COOKIE } from "@/lib/i18n";
import { verifyDocumentSignature } from "@/lib/crypto";
import Header from "@/components/Header";
import OpenPanel from "@/components/OpenPanel";

export const dynamic = "force-dynamic";

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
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
    .prepare("SELECT filename, mime, size, sha256_plain, signature FROM documents WHERE case_id = ?")
    .get(id) as { filename: string; mime: string; size: number; sha256_plain: string; signature: string };
  const heirs = db
    .prepare("SELECT full_name, relation, email, share_percent FROM heirs WHERE case_id = ?")
    .all(id) as { full_name: string; relation: string | null; email: string | null; share_percent: number | null }[];
  const custodians = db
    .prepare("SELECT idx, custodian FROM key_shares WHERE case_id = ? ORDER BY idx")
    .all(id) as { idx: number; custodian: string }[];
  const approvers = db
    .prepare("SELECT role_label, approved_at FROM approvers WHERE case_id = ?")
    .all(id) as { role_label: string; approved_at: string | null }[];
  const audit = db
    .prepare("SELECT seq, action, actor, details, ts, hash FROM audit_log WHERE case_id = ? ORDER BY seq")
    .all(id) as { seq: number; action: string; actor: string; details: string; ts: string; hash: string }[];

  const sigOk = verifyDocumentSignature(doc.sha256_plain, doc.signature, kase.dsa_public as string);
  const opened = kase.status === "opened";

  return (
    <div className="flex min-h-screen flex-col">
      <Header lang={lang} userName={user.full_name} />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-6 py-10">
        <div>
          <Link href="/dashboard" className="text-sm text-slate-500 hover:text-amber-300">
            ← {t.back}
          </Link>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold text-slate-100">{kase.title}</h1>
            <div className="flex items-center gap-3">
              <span
                className={`rounded-full px-3 py-1 text-sm font-medium ${
                  opened ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"
                }`}
              >
                {opened ? t.status_opened : `🔒 ${t.status_sealed}`}
              </span>
              <Link
                href={`/cases/${id}/report`}
                className="rounded-md border border-slate-600 px-3 py-1 text-sm text-slate-300 hover:border-amber-400 hover:text-amber-300"
              >
                📄 {t.forensic_report}
              </Link>
            </div>
          </div>
          <p className="mt-1 text-slate-400">
            {t.testator}: {kase.testator_name} · {t.created}: {kase.created_at}
            {kase.opened_at ? ` · ${t.opened_at}: ${kase.opened_at}` : ""}
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="mb-3 font-semibold text-slate-200">{t.document}</h3>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">{t.document}</dt>
                  <dd className="text-slate-300">{doc.filename} ({(doc.size / 1024).toFixed(1)} KB)</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.doc_sha256}</dt>
                  <dd className="break-all font-mono text-xs text-slate-400">{doc.sha256_plain}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">{t.doc_signature}</dt>
                  <dd className={sigOk ? "text-emerald-400" : "text-red-400"}>
                    {sigOk ? `✓ ${t.sig_valid}` : `✗ ${t.sig_invalid}`}
                  </dd>
                </div>
              </dl>
              {opened && (
                <div className="mt-4 space-y-2 border-t border-slate-800 pt-4">
                  <p className="text-xs text-emerald-300">{t.opened_notice}</p>
                  <div className="flex gap-3">
                    <a href={`/api/cases/${id}/document`} target="_blank"
                      className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500">
                      {t.view_document}
                    </a>
                    <a href={`/api/cases/${id}/document?download=1`}
                      className="rounded-md border border-slate-600 px-3 py-1.5 text-sm text-slate-300 hover:border-emerald-400">
                      ⬇ {t.download}
                    </a>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="mb-3 font-semibold text-slate-200">{t.heirs}</h3>
              <table className="w-full text-sm">
                <tbody>
                  {heirs.map((h, i) => (
                    <tr key={i} className="border-b border-slate-800 last:border-0">
                      <td className="py-2 text-slate-200">{h.full_name}</td>
                      <td className="py-2 text-slate-400">{h.relation}</td>
                      <td className="py-2 text-right text-slate-400">
                        {h.share_percent != null ? `%${h.share_percent}` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="mb-3 font-semibold text-slate-200">{t.custodians}</h3>
              <ul className="space-y-1.5 text-sm text-slate-400">
                {custodians.map((c) => (
                  <li key={c.idx}>
                    <span className="mr-2 font-mono text-slate-600">#{c.idx}</span>
                    {tr[c.custodian] ?? c.custodian}
                  </li>
                ))}
              </ul>
              <h3 className="mb-2 mt-5 font-semibold text-slate-200">{t.approvers}</h3>
              <ul className="space-y-1.5 text-sm">
                {approvers.map((a, i) => (
                  <li key={i} className="flex justify-between text-slate-400">
                    <span>{tr[a.role_label] ?? a.role_label}</span>
                    {a.approved_at ? (
                      <span className="text-emerald-400">✓ {a.approved_at}</span>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-6">
            {!opened && <OpenPanel lang={lang} caseId={id} />}

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="font-semibold text-slate-200">{t.audit_log}</h3>
              <p className="mt-1 text-xs text-slate-500">{t.audit_desc}</p>
              <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
                {audit.map((a) => (
                  <div key={a.seq} className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs">
                    <div className="flex justify-between">
                      <span className="font-mono font-semibold text-amber-300">
                        #{a.seq} {a.action}
                      </span>
                      <span className="text-slate-500">{a.ts.replace("T", " ").slice(0, 19)}</span>
                    </div>
                    <div className="mt-1 text-slate-400">
                      {t.actor}: {a.actor}
                    </div>
                    <div className="mt-0.5 break-all text-slate-500">{a.details}</div>
                    <div className="mt-1 break-all font-mono text-[10px] text-slate-600">{a.hash}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
      <footer className="border-t border-slate-800 py-4 text-center text-xs text-slate-600">{t.kgmp_footer}</footer>
    </div>
  );
}
