"use client";

import { Check, Loader2, Sparkles, Zap, Search } from "lucide-react";
import { STORE_INFO, STORE_KEYS } from "@/lib/stores";
import type { ComparisonMode, StoreKey } from "@/lib/types";

interface CompareControlsProps {
  selectedStores: StoreKey[];
  onToggleStore: (store: StoreKey) => void;
  mode: ComparisonMode;
  onChangeMode: (mode: ComparisonMode) => void;
  itemCount: number;
  loading: boolean;
  onCompare: () => void;
}

export function CompareControls({
  selectedStores,
  onToggleStore,
  mode,
  onChangeMode,
  itemCount,
  loading,
  onCompare,
}: CompareControlsProps) {
  return (
    <section className="no-print zolinsky-card p-4 sm:p-5">
      <h2 className="mb-3 text-lg font-extrabold text-slate-900">2. בחירת רשתות ומצב השוואה</h2>

      {/* Store Toggles */}
      <div className="mb-4">
        <p className="mb-2 text-xs font-semibold text-slate-600">רשתות להשוואה:</p>
        <div className="flex flex-wrap gap-2">
          {STORE_KEYS.map((key) => {
            const info = STORE_INFO[key];
            const active = selectedStores.includes(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => onToggleStore(key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "border-teal-700 bg-teal-700 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {active && <Check className="h-3.5 w-3.5" />}
                <span>{info.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode Selection (Fast & Super-Fast ONLY) */}
      <div className="mb-4 grid gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onChangeMode("super_fast")}
          className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-right transition ${
            mode === "super_fast"
              ? "border-teal-700 bg-teal-50/70 shadow-xs"
              : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              mode === "super_fast" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold text-slate-900">סופר-מהיר (טורבו)</span>
              <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                מיידי
              </span>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              התאמה מדויקת ומהירה ישירות מקבצי שקיפות חוק המזון. ללא דפדפן, ללא עלות AI.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode("fast")}
          className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-right transition ${
            mode === "fast"
              ? "border-teal-700 bg-teal-50/70 shadow-xs"
              : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              mode === "fast" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            <Search className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold text-slate-900">מהיר (מורחב + חלופות)</span>
              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                מומלץ
              </span>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              התאמה חכמה עם מילים נרדפות, אחוזי שומן ומשקל + עד 3 חלופות לבחירה בכל מוצר.
            </p>
          </div>
        </button>
      </div>

      {/* Primary Compare CTA */}
      <button
        type="button"
        disabled={loading || itemCount === 0 || selectedStores.length === 0}
        onClick={onCompare}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-teal-700 to-emerald-600 px-6 py-3.5 text-base font-extrabold text-white shadow-md transition hover:from-teal-800 hover:to-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>זולינסקי בודק מחירים...</span>
          </>
        ) : (
          <>
            <Sparkles className="h-5 w-5 text-amber-300" />
            <span>
              השווה סל עכשיו ({itemCount} פריטים · {selectedStores.length} רשתות)
            </span>
          </>
        )}
      </button>
    </section>
  );
}
