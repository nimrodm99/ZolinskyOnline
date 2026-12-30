"use client";

import { ShieldCheck } from "lucide-react";
import { InstallButton } from "./InstallButton";

export function Header() {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
        <a href="#top" className="flex items-center gap-2.5">
          <img
            src="/images/zolinsky-mascot.png"
            alt="זולינסקי"
            width={40}
            height={40}
            className="h-10 w-10 rounded-full border-2 border-teal-700 bg-emerald-50 object-cover shadow-xs"
          />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-lg font-extrabold tracking-tight text-teal-800">זולינסקי</span>
              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                Zolinsky
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-500">השוואת סלי קניות בישראל</p>
          </div>
        </a>

        <div className="flex items-center gap-2">
          <a
            href="#privacy"
            className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 sm:inline-flex"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>הרשימות נשמרות רק אצלך</span>
          </a>
          <InstallButton compact />
        </div>
      </div>
    </header>
  );
}
