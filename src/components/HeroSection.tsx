"use client";

import { ShieldCheck, Sparkles, Zap, Database } from "lucide-react";
import type { CatalogMeta } from "@/lib/types";

interface HeroSectionProps {
  meta: CatalogMeta | null;
  onLoadSample: () => void;
}

export function HeroSection({ meta, onLoadSample }: HeroSectionProps) {
  const formattedDate = meta?.synced_at
    ? new Date(meta.synced_at).toLocaleDateString("he-IL")
    : null;
  const totalItems = meta?.total_items ? meta.total_items.toLocaleString("he-IL") : null;

  return (
    <section
      id="top"
      className="no-print relative overflow-hidden rounded-3xl border border-teal-200/70 bg-gradient-to-bl from-emerald-50 via-white to-amber-50/60 p-4 shadow-xs sm:p-7"
    >
      <div className="grid items-center gap-5 sm:grid-cols-[1fr_210px]">
        <div className="space-y-3.5">
          <div className="inline-flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-700 px-3 py-1 text-xs font-bold text-white">
              <Zap className="h-3.5 w-3.5" />
              ללא הרשמה · ללא עלות AI
            </span>
            {formattedDate && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
                <Database className="h-3 w-3 text-teal-700" />
                עודכן {formattedDate}
                {totalItems ? ` · ${totalItems} מוצרים` : ""}
              </span>
            )}
          </div>

          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-3xl">
            מצאו איפה סל הקניות שלכם{" "}
            <span className="text-teal-700 underline decoration-amber-400 decoration-4 underline-offset-4">
              באמת הכי זול
            </span>
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
            השוו בשניות בין <strong className="text-slate-800">שופרסל</strong>,{" "}
            <strong className="text-slate-800">ויקטורי</strong>,{" "}
            <strong className="text-slate-800">רמי לוי</strong>,{" "}
            <strong className="text-slate-800">קרפור</strong> ו
            <strong className="text-slate-800">חצי חינם</strong> על בסיס נתוני השקיפות הרשמיים
            של חוק המזון. בסיום מקבלים דוח PDF ופרומפט מוכן לסוכן ה-AI שלכם.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-sm font-extrabold text-slate-900 shadow-xs transition hover:bg-amber-500 active:scale-95"
            >
              <Sparkles className="h-4 w-4" />
              טען רשימה לדוגמה (12 פריטים)
            </button>
            <a
              href="#privacy"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-50"
            >
              <ShieldCheck className="h-4 w-4" />
              הרשימות נשארות רק על המכשיר שלך
            </a>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center">
          <div className="relative">
            <img
              src="/images/zolinsky-mascot.png"
              alt="הדמות של זולינסקי עם משקפיים, קבלה ארוכה כחרב ועגלת קניות מלאה"
              width={210}
              height={210}
              className="h-40 w-40 rounded-full object-contain drop-shadow-md sm:h-52 sm:w-52"
            />
          </div>
          <div className="mt-2 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-center text-xs font-bold text-slate-800 shadow-xs">
            ״אני חותך מחירים בקבלה — לא בפרטיות שלכם!״
          </div>
        </div>
      </div>
    </section>
  );
}
