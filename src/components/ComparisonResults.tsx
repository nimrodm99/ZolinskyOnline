"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Award,
  Clock,
  RefreshCw,
  TrendingDown,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { STORE_INFO } from "@/lib/stores";
import type { ComparisonResponse, StoreKey } from "@/lib/types";

interface ComparisonResultsProps {
  result: ComparisonResponse;
  onSelectAlternative: (rowIndex: number, storeKey: StoreKey, code: string) => void;
  onPickChainForPrompt: (storeKey: StoreKey) => void;
}

export function ComparisonResults({
  result,
  onSelectAlternative,
  onPickChainForPrompt,
}: ComparisonResultsProps) {
  const [expandedMissing, setExpandedMissing] = useState<StoreKey | null>(null);
  const { recommendation, stores, rows } = result;
  const cheapest = recommendation.cheapest;
  const winner = recommendation.winner;

  return (
    <section id="results" className="no-print space-y-4">
      {/* Winner & Cheapest Banner */}
      <div className="zolinsky-card overflow-hidden border-2 border-teal-600/80">
        <div className="bg-gradient-to-l from-teal-700 to-emerald-700 px-4 py-3 text-white sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-300" />
              <h2 className="text-lg font-extrabold">3. תוצאות ההשוואה</h2>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <Clock className="h-3.5 w-3.5" />
              <span>
                {result.mode === "super_fast" ? "סופר-מהיר" : "מהיר"} ·{" "}
                {(result.durationMs / 1000).toFixed(2)} שנ&apos;
              </span>
            </div>
          </div>
        </div>

        <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
          {/* Cheapest Chain */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <div className="text-xs font-bold text-emerald-800">הרשת הזולה ביותר</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {cheapest?.label ?? "—"}
            </div>
            <div className="mt-0.5 text-sm font-bold text-emerald-800">
              {cheapest?.price != null ? `${cheapest.price.toFixed(2)} ₪` : "—"}
              <span className="mr-1 text-xs font-medium text-slate-600">(כולל משלוח משוער)</span>
            </div>
          </div>

          {/* Savings */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
            <div className="flex items-center gap-1 text-xs font-bold text-amber-800">
              <TrendingDown className="h-3.5 w-3.5" />
              חיסכון מקסימלי בסל
            </div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {recommendation.maxSavingsAmount.toFixed(2)} ₪
            </div>
            <div className="mt-0.5 text-xs font-semibold text-amber-900">
              {recommendation.maxSavingsPercent > 0 && recommendation.mostExpensiveLabel
                ? `${recommendation.maxSavingsPercent}% זול יותר מ${recommendation.mostExpensiveLabel}`
                : "השוו לפחות 2 רשתות לחישוב חיסכון"}
            </div>
          </div>

          {/* Weighted Recommendation */}
          <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-3.5">
            <div className="text-xs font-bold text-teal-800">המלצת זולינסקי המשוקללת</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {winner?.label ?? "—"}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-teal-900">
              {winner
                ? `ציון ${winner.totalScore.toFixed(2)}/10 · מחיר ${Math.round(
                    recommendation.weights.price * 100
                  )}%, איכות ${Math.round(recommendation.weights.goods * 100)}%, שירות ${Math.round(
                    recommendation.weights.service * 100
                  )}%`
                : "—"}
            </div>
          </div>
        </div>

        {/* Zolinsky Mascot Tip */}
        {cheapest && (
          <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-3 sm:mx-5">
            <img
              src="/images/zolinsky-mascot.png"
              alt="זולינסקי"
              width={48}
              height={48}
              className="h-12 w-12 shrink-0 rounded-full border border-teal-700 bg-white object-cover"
            />
            <p className="text-xs leading-relaxed font-semibold text-slate-800 sm:text-sm">
              ״בדקתי אגורה-אגורה! אצל <strong>{cheapest.label}</strong> הסל הכי זול ({cheapest.price?.toFixed(2)} ₪)
              {cheapest.missing > 0
                ? `, רק שימו לב שחסרים ${cheapest.missing} פריטים בקובץ השקיפות.`
                : " וכל הפריטים נמצאו!"}{" "}
              גללו למטה לפרומפט המוכן לסוכן ה-AI שלכם ולדוח ה-PDF.״
            </p>
          </div>
        )}
      </div>

      {/* Per-Chain Cards (Mobile-first grid) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {recommendation.rows.map((row) => {
          const info = STORE_INFO[row.key];
          const isOpen = expandedMissing === row.key;
          return (
            <div
              key={row.key}
              className={`zolinsky-card flex flex-col justify-between p-4 ${
                row.isCheapest ? "ring-2 ring-emerald-500" : ""
              }`}
            >
              <div>
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white">
                        {row.rank}
                      </span>
                      <h3 className="text-base font-extrabold text-slate-900">{row.label}</h3>
                      {row.isCheapest && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          הכי זולה
                        </span>
                      )}
                      {row.isRecommended && !row.isCheapest && (
                        <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                          מומלצת
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                      איכות סחורה {row.goodsQuality.toFixed(1)} · שירות {row.serviceQuality.toFixed(1)}
                    </p>
                  </div>
                  <div className="text-left">
                    <div className="text-xl font-extrabold text-teal-800">
                      {row.price !== null ? `${row.price.toFixed(2)} ₪` : "—"}
                    </div>
                    <div className="text-[10px] font-medium text-slate-500">
                      ציון {row.totalScore.toFixed(2)}/10
                    </div>
                  </div>
                </div>

                <div className="space-y-1 rounded-xl bg-slate-50 p-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">פריטים שנמצאו</span>
                    <span className="font-bold text-slate-900">
                      {row.found} מתוך {row.totalItems}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">מוצרים (לפני משלוח)</span>
                    <span className="font-bold text-slate-900">{row.subtotal.toFixed(2)} ₪</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">משלוח אונליין משוער</span>
                    <span className="font-bold text-slate-900">{row.deliveryFee.toFixed(2)} ₪</span>
                  </div>
                  {row.savingsVsMax > 0 && (
                    <div className="flex justify-between border-t border-slate-200 pt-1 text-emerald-700">
                      <span className="font-semibold">חיסכון מול היקרה ביותר</span>
                      <span className="font-extrabold">{row.savingsVsMax.toFixed(2)} ₪</span>
                    </div>
                  )}
                </div>

                {row.missing > 0 && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => setExpandedMissing(isOpen ? null : row.key)}
                      className="flex w-full items-center justify-between rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700"
                    >
                      <span className="flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {row.missing} פריטים חסרים
                      </span>
                      {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                    {isOpen && (
                      <ul className="mt-1.5 flex flex-wrap gap-1">
                        {row.missingItems.map((name) => (
                          <li
                            key={name}
                            className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-medium text-rose-800"
                          >
                            {name}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPickChainForPrompt(row.key)}
                  className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-800"
                >
                  בחר לפרומפט ו-PDF
                </button>
                <a
                  href={info.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  לאתר
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Itemized Comparison Table */}
      <div className="zolinsky-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
          <h3 className="text-base font-extrabold text-slate-900">
            טבלת השוואת מוצרים ({rows.length} פריטים)
          </h3>
          {result.mode === "fast" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
              <RefreshCw className="h-3 w-3" />
              במצב מהיר אפשר להחליף חלופה ישירות בכל תא
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-right text-xs">
            <thead>
              <tr className="bg-teal-700 text-white">
                <th className="w-9 px-2 py-2.5 text-center font-bold">#</th>
                <th className="w-48 px-3 py-2.5 font-bold">מוצר מבוקש</th>
                {stores.map((s) => (
                  <th key={s.key} className="px-3 py-2.5 font-bold">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                // Find lowest line price among in-stock cells for subtle highlight
                const inStockPrices = stores
                  .map((s) => row.stores[s.key]?.linePrice)
                  .filter((p): p is number => typeof p === "number" && p > 0);
                const minLine = inStockPrices.length > 1 ? Math.min(...inStockPrices) : null;

                return (
                  <tr key={row.itemId} className="hover:bg-slate-50/70">
                    <td className="px-2 py-2.5 text-center font-bold text-slate-400">
                      {row.index}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">{row.name}</div>
                      <div className="text-[11px] text-slate-500">
                        כמות: {row.qty} {row.unit}
                      </div>
                    </td>

                    {stores.map((s) => {
                      const cell = row.stores[s.key];
                      if (!cell || cell.status !== "in_stock" || cell.linePrice === null) {
                        return (
                          <td key={s.key} className="px-3 py-2.5 align-top">
                            <span className="inline-block rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                              חסר בקובץ
                            </span>
                          </td>
                        );
                      }

                      const isLowest = minLine !== null && Math.abs(cell.linePrice - minLine) < 0.01;

                      return (
                        <td
                          key={s.key}
                          className={`px-3 py-2.5 align-top ${
                            isLowest ? "bg-emerald-50/60" : ""
                          }`}
                        >
                          <div
                            className={`text-sm font-extrabold ${
                              isLowest ? "text-emerald-800" : "text-slate-900"
                            }`}
                          >
                            {cell.linePrice.toFixed(2)} ₪
                          </div>
                          <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                            {cell.matchedName}
                          </div>

                          {result.mode === "fast" &&
                            cell.alternatives &&
                            cell.alternatives.length > 1 && (
                              <select
                                aria-label={`בחר חלופה עבור ${row.name} ב${s.label}`}
                                value={cell.selectedCode ?? cell.alternatives[0].code}
                                onChange={(e) =>
                                  onSelectAlternative(row.index, s.key, e.target.value)
                                }
                                className="mt-1.5 w-full max-w-[180px] rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[10px] font-medium text-slate-700 outline-none focus:border-teal-600"
                              >
                                {cell.alternatives.map((alt) => (
                                  <option key={alt.code} value={alt.code}>
                                    {alt.linePrice.toFixed(2)} ₪ — {alt.name.slice(0, 26)}
                                  </option>
                                ))}
                              </select>
                            )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
