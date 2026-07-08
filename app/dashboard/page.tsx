import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getDict, normalizeLang, LANG_COOKIE } from "@/lib/i18n";
import Header from "@/components/Header";

export const dynamic = "force-dynamic";

interface CaseRow {
  id: string;
  title: string;
  testator_name: string;
  status: string;
  created_at: string;
  opened_at: string | null;
}

export default async function Dashboard() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const t = getDict(lang);

  const db = getDb();
  const rows = db
    .prepare("SELECT id, title, testator_name, status, created_at, opened_at FROM cases WHERE owner_id = ? ORDER BY created_at DESC")
    .all(user.id) as CaseRow[];

  return (
    <div className="flex min-h-screen flex-col">
      <Header lang={lang} userName={user.full_name} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-100">{t.cases}</h1>
          <Link
            href="/cases/new"
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            + {t.new_case}
          </Link>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-700 p-16 text-center text-slate-500">
            {t.no_cases}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {rows.map((c) => (
              <Link
                key={c.id}
                href={`/cases/${c.id}`}
                className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition-colors hover:border-amber-500/50"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-semibold text-slate-100">{c.title}</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      c.status === "opened"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {c.status === "opened" ? t.status_opened : `🔒 ${t.status_sealed}`}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-400">
                  {t.testator}: {c.testator_name}
                </p>
                <p className="mt-3 text-xs text-slate-600">
                  {t.created}: {c.created_at}
                  {c.opened_at ? ` · ${t.opened_at}: ${c.opened_at}` : ""}
                </p>
              </Link>
            ))}
          </div>
        )}
      </main>
      <footer className="border-t border-slate-800 py-4 text-center text-xs text-slate-600">{t.kgmp_footer}</footer>
    </div>
  );
}
