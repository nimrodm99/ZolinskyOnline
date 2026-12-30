"use client";

import { buildAgentPrompt } from "@/lib/agent-prompt";
import type { ComparisonResponse, StoreKey } from "@/lib/types";

interface PrintReportViewProps {
  result: ComparisonResponse;
  selectedStore: StoreKey;
}

/**
 * Clean RTL @media print fallback rendered invisibly on screen,
 * so clicking "הדפס" produces a crisp Hebrew PDF even without client-side font loading.
 */
export function PrintReportView({ result, selectedStore }: PrintReportViewProps) {
  const promptText = buildAgentPrompt(result, selectedStore);
  const { recommendation, stores, rows } = result;
  const dateStr = new Date(result.comparedAt).toLocaleDateString("he-IL");

  return (
    <div className="print-only text-slate-900" dir="rtl">
      <div className="mb-4 flex items-center justify-between border-b-2 border-teal-700 pb-3">
        <div>
          <h1 className="text-2xl font-extrabold text-teal-800">זולינסקי - דוח השוואת סל קניות</h1>
          <p className="text-xs text-slate-600">
            מצב: {result.mode === "super_fast" ? "סופר-מהיר" : "מהיר"} · תאריך: {dateStr} ·{" "}
            {rows.length} פריטים · {stores.length} רשתות
          </p>
        </div>
        <img
          src="/images/zolinsky-mascot.png"
          alt="זולינסקי"
          width={64}
          height={64}
          className="h-16 w-16 rounded-full border border-teal-700"
        />
      </div>

      <div className="print-avoid-break mb-4 rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm">
        <strong>הרשת הזולה ביותר:</strong>{" "}
        {recommendation.cheapest
          ? `${recommendation.cheapest.label} (${recommendation.cheapest.price?.toFixed(2)} ₪)`
          : "—"}{" "}
        · <strong>חיסכון מקסימלי:</strong> {recommendation.maxSavingsAmount.toFixed(2)} ₪ (
        {recommendation.maxSavingsPercent}%)
      </div>

      <table className="mb-5 w-full border-collapse text-right text-xs">
        <thead>
          <tr className="bg-teal-700 text-white">
            <th className="border border-teal-700 px-2 py-1">#</th>
            <th className="border border-teal-700 px-2 py-1">רשת</th>
            <th className="border border-teal-700 px-2 py-1">פריטים</th>
            <th className="border border-teal-700 px-2 py-1">מוצרים</th>
            <th className="border border-teal-700 px-2 py-1">משלוח משוער</th>
            <th className="border border-teal-700 px-2 py-1">סה&quot;כ</th>
            <th className="border border-teal-700 px-2 py-1">ציון</th>
          </tr>
        </thead>
        <tbody>
          {recommendation.rows.map((r) => (
            <tr key={r.key}>
              <td className="border border-slate-300 px-2 py-1">{r.rank}</td>
              <td className="border border-slate-300 px-2 py-1 font-bold">{r.label}</td>
              <td className="border border-slate-300 px-2 py-1">
                {r.found}/{r.totalItems}
              </td>
              <td className="border border-slate-300 px-2 py-1">{r.subtotal.toFixed(2)} ₪</td>
              <td className="border border-slate-300 px-2 py-1">{r.deliveryFee.toFixed(2)} ₪</td>
              <td className="border border-slate-300 px-2 py-1 font-bold">
                {r.price?.toFixed(2) ?? "—"} ₪
              </td>
              <td className="border border-slate-300 px-2 py-1">{r.totalScore.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="mb-6 w-full border-collapse text-right text-[10px]">
        <thead>
          <tr className="bg-teal-700 text-white">
            <th className="border border-teal-700 px-1.5 py-1">#</th>
            <th className="border border-teal-700 px-1.5 py-1">מוצר</th>
            <th className="border border-teal-700 px-1.5 py-1">כמות</th>
            {stores.map((s) => (
              <th key={s.key} className="border border-teal-700 px-1.5 py-1">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.itemId}>
              <td className="border border-slate-300 px-1.5 py-1">{row.index}</td>
              <td className="border border-slate-300 px-1.5 py-1 font-bold">{row.name}</td>
              <td className="border border-slate-300 px-1.5 py-1">
                {row.qty} {row.unit}
              </td>
              {stores.map((s) => {
                const cell = row.stores[s.key];
                return (
                  <td key={s.key} className="border border-slate-300 px-1.5 py-1">
                    {cell?.status === "in_stock" && cell.linePrice !== null
                      ? `${cell.linePrice.toFixed(2)} ₪`
                      : "חסר"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="print-avoid-break rounded-xl border-2 border-teal-700 bg-slate-50 p-4">
        <h2 className="mb-2 text-base font-extrabold text-teal-800">
          פרומפט מוכן להעתקה לסוכן ה-AI שלך
        </h2>
        <pre className="whitespace-pre-wrap font-[family-name:var(--font-heebo)] text-xs leading-relaxed">
          {promptText}
        </pre>
      </div>
    </div>
  );
}
