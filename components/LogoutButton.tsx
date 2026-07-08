"use client";

import { useRouter } from "next/navigation";

export default function LogoutButton({ label }: { label: string }) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
      className="no-print rounded-md border border-slate-600 px-3 py-1 text-sm text-slate-300 hover:border-red-400 hover:text-red-300 transition-colors"
    >
      {label}
    </button>
  );
}
