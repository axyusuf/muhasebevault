import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { getDict, normalizeLang, LANG_COOKIE } from "@/lib/i18n";
import Header from "@/components/Header";
import NewCaseForm from "@/components/NewCaseForm";

export const dynamic = "force-dynamic";

export default async function NewCasePage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const t = getDict(lang);

  return (
    <div className="flex min-h-screen flex-col">
      <Header lang={lang} userName={user.full_name} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
        <Link href="/dashboard" className="no-print text-sm text-slate-500 hover:text-amber-300">
          ← {t.back}
        </Link>
        <h1 className="mb-8 mt-2 text-2xl font-bold text-slate-100">{t.new_case}</h1>
        <NewCaseForm lang={lang} />
      </main>
    </div>
  );
}
