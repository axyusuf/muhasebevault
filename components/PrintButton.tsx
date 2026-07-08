"use client";

export default function PrintButton({ label, dark }: { label: string; dark?: boolean }) {
  return (
    <button
      onClick={() => window.print()}
      className={
        "no-print rounded-md px-4 py-2 text-sm font-medium transition-colors " +
        (dark
          ? "bg-slate-800 text-amber-300 border border-amber-500/40 hover:bg-slate-700"
          : "bg-slate-900 text-white hover:bg-slate-700")
      }
    >
      🖨 {label}
    </button>
  );
}
