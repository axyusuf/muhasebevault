import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getDict, normalizeLang, LANG_COOKIE } from "@/lib/i18n";
import AuthForm from "@/components/AuthForm";
import Header from "@/components/Header";

export default async function Home() {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const t = getDict(lang);

  return (
    <div className="flex min-h-screen flex-col">
      <Header lang={lang} />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-10 px-6 py-16 lg:flex-row lg:items-start lg:gap-16">
        <div className="flex-1">
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-slate-100">
            {t.app_full}
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-slate-400">{t.tagline}</p>
          <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-400">{t.security_model}</h2>
            <ul className="space-y-2 text-sm text-slate-300">
              {t.security_bullets.map((b) => (
                <li key={b} className="flex items-start gap-2">
                  <span className="text-emerald-400">✓</span> {b}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <AuthForm lang={lang} />
      </main>
      <footer className="border-t border-slate-800 py-4 text-center text-xs text-slate-600">{t.kgmp_footer}</footer>
    </div>
  );
}
