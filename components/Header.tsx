import Link from "next/link";
import LangToggle from "./LangToggle";
import LogoutButton from "./LogoutButton";
import { getDict, type Lang } from "@/lib/i18n";

export default function Header({ lang, userName }: { lang: Lang; userName?: string }) {
  const t = getDict(lang);
  return (
    <header className="no-print border-b border-slate-800 bg-slate-950/80">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <Link href={userName ? "/dashboard" : "/"} className="flex items-center gap-2">
          <span className="text-xl">⚛️</span>
          <span className="font-bold tracking-tight text-slate-100">
            {t.app_name} <span className="hidden text-sm font-normal text-slate-500 sm:inline">· {t.app_full}</span>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          {userName && <span className="hidden text-sm text-slate-400 sm:inline">{userName}</span>}
          <LangToggle lang={lang} />
          {userName && <LogoutButton label={t.logout} />}
        </div>
      </div>
    </header>
  );
}
