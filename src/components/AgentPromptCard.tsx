"use client";

import { useState } from "react";
import { Bot, Check, Copy, FileDown, Loader2, Printer } from "lucide-react";
import { buildAgentPrompt } from "@/lib/agent-prompt";
import { downloadComparisonPdf } from "@/lib/pdf-generator";
import type { ComparisonResponse, StoreKey } from "@/lib/types";

interface AgentPromptCardProps {
  result: ComparisonResponse;
  selectedStore: StoreKey;
  onChangeStore: (store: StoreKey) => void;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

export function AgentPromptCard({
  result,
  selectedStore,
  onChangeStore,
  onNotify,
}: AgentPromptCardProps) {
  const [copied, setCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const promptText = buildAgentPrompt(result, selectedStore);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      onNotify("הפרומפט הועתק! הדביקו אותו לסוכן ה-AI שלכם כדי למלא את העגלה");
    } catch {
      onNotify("לא ניתן להעתיק אוטומטית — סמנו והעתיקו ידנית", "error");
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadComparisonPdf(result, selectedStore);
      onNotify("דוח ה-PDF (כולל הפרומפט בפנים) ירד בהצלחה!");
    } catch (err) {
      console.error("PDF generation failed:", err);
      onNotify("הפקת ה-PDF נכשלה — נסו את כפתור ״הדפס / שמור כ-PDF״", "error");
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <section
      id="agent-prompt"
      className="no-print zolinsky-card border-2 border-teal-200 bg-gradient-to-b from-teal-50/40 to-white p-4 sm:p-6"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              4. פרומפט מוכן לסוכן ה-AI שלך ודוח PDF
            </h2>
            <p className="text-xs text-slate-600">
              העתיקו את הפרומפט ושלחו לסוכן ה-AI שלכם — הוא ימלא את העגלה ויעצור לפני התשלום לאישורכם.
            </p>
          </div>
        </div>
      </div>

      {/* Store Selector for Prompt & PDF */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-bold text-slate-700">רשת יעד לעגלה:</span>
        {result.stores.map((s) => {
          const isSelected = s.key === selectedStore;
          const isCheapest = result.recommendation.cheapest?.key === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => onChangeStore(s.key)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                isSelected
                  ? "border-teal-700 bg-teal-700 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {s.label}
              {isCheapest ? " ★" : ""}
            </button>
          );
        })}
      </div>

      {/* Action Buttons */}
      <div className="mb-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleCopyPrompt}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.99] sm:flex-none"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? "הפרומפט הועתק!" : "העתק פרומפט לסוכן AI"}</span>
        </button>

        <button
          type="button"
          disabled={downloadingPdf}
          onClick={handleDownloadPdf}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-extrabold text-slate-900 shadow-xs transition hover:bg-amber-500 active:scale-[0.99] disabled:opacity-60 sm:flex-none"
        >
          {downloadingPdf ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FileDown className="h-4 w-4" />
          )}
          <span>{downloadingPdf ? "מייצר PDF..." : "הורד דוח PDF (כולל הפרומפט)"}</span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-4 w-4" />
          <span>הדפס</span>
        </button>
      </div>

      {/* Prompt Preview */}
      <div className="relative">
        <pre
          dir="rtl"
          className="max-h-96 overflow-auto whitespace-pre-wrap rounded-2xl border border-slate-200 bg-white p-4 font-[family-name:var(--font-heebo)] text-xs leading-relaxed text-slate-800 shadow-inner sm:text-sm"
        >
          {promptText}
        </pre>
      </div>
    </section>
  );
}
