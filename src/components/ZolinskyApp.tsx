"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, Link2, X } from "lucide-react";
import { AgentPromptCard } from "./AgentPromptCard";
import { CompareControls } from "./CompareControls";
import { ComparisonResults } from "./ComparisonResults";
import { Header } from "./Header";
import { HeroSection } from "./HeroSection";
import { PrintReportView } from "./PrintReportView";
import { PrivacySection } from "./PrivacySection";
import { ShoppingListEditor } from "./ShoppingListEditor";
import { decodeListFromShareHash } from "@/lib/list-codec";
import {
  createListId,
  createSampleList,
  loadActiveListId,
  loadListsFromDevice,
  saveActiveListId,
  saveListsToDevice,
} from "@/lib/local-lists";
import { recomputeComparisonWithSelection } from "@/lib/recommendation";
import { STORE_KEYS } from "@/lib/stores";
import type {
  CatalogMeta,
  ComparisonMode,
  ComparisonResponse,
  SavedShoppingList,
  StoreKey,
} from "@/lib/types";

export function ZolinskyApp({ initialMeta }: { initialMeta: CatalogMeta | null }) {
  const [lists, setLists] = useState<SavedShoppingList[]>([]);
  const [activeListId, setActiveListId] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);

  const [selectedStores, setSelectedStores] = useState<StoreKey[]>(STORE_KEYS);
  const [mode, setMode] = useState<ComparisonMode>("fast");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ComparisonResponse | null>(null);
  const [promptStore, setPromptStore] = useState<StoreKey>("shufersal");

  const [incomingShared, setIncomingShared] = useState<SavedShoppingList | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);
  const [meta, setMeta] = useState<CatalogMeta | null>(initialMeta);

  const notify = useCallback((msg: string, tone: "ok" | "error" = "ok") => {
    setToast({ msg, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Hydrate lists from IndexedDB / localStorage on mount & check URL share link
  useEffect(() => {
    let active = true;
    (async () => {
      const saved = await loadListsFromDevice();
      if (!active) return;

      if (saved.length > 0) {
        setLists(saved);
        const storedActive = loadActiveListId();
        const found = saved.find((l) => l.id === storedActive);
        setActiveListId(found ? found.id : saved[0].id);
      } else {
        const starter: SavedShoppingList = {
          id: createListId(),
          name: "רשימת הקניות שלי",
          items: [],
          updatedAt: new Date().toISOString(),
        };
        setLists([starter]);
        setActiveListId(starter.id);
      }

      // Check incoming shared list in URL fragment (#list=...) or query fallback (?list=...)
      const hashList = decodeListFromShareHash(window.location.hash);
      const searchList = !hashList ? decodeListFromShareHash(window.location.search) : null;
      const incoming = hashList || searchList;
      if (incoming) {
        setIncomingShared(incoming);
      }

      setHydrated(true);
    })();

    // Refresh public catalog freshness metadata asynchronously
    fetch("/api/catalog-meta")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CatalogMeta | null) => {
        if (active && data) setMeta(data);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  const persistLists = useCallback((nextLists: SavedShoppingList[], nextActiveId?: string) => {
    setLists(nextLists);
    saveListsToDevice(nextLists).catch(() => undefined);
    if (nextActiveId) {
      setActiveListId(nextActiveId);
      saveActiveListId(nextActiveId);
    }
  }, []);

  const activeList = lists.find((l) => l.id === activeListId) ?? lists[0];

  const handleSelectList = (id: string) => {
    setActiveListId(id);
    saveActiveListId(id);
  };

  const handleLoadSample = () => {
    const sample = createSampleList();
    const next = [...lists, sample];
    persistLists(next, sample.id);
    notify("נטענה רשימה לדוגמה (12 פריטים) — נשמרת רק במכשיר שלך!");
  };

  const handleAcceptShared = () => {
    if (!incomingShared) return;
    const next = [...lists, incomingShared];
    persistLists(next, incomingShared.id);
    setIncomingShared(null);
    // Clean URL fragment cleanly
    window.history.replaceState(null, "", window.location.pathname);
    notify(`הרשימה "${incomingShared.name}" נשמרה במכשיר שלך!`);
  };

  const handleDismissShared = () => {
    setIncomingShared(null);
    window.history.replaceState(null, "", window.location.pathname);
  };

  const handleToggleStore = (store: StoreKey) => {
    setSelectedStores((prev) => {
      if (prev.includes(store)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== store);
      }
      return [...prev, store];
    });
  };

  const handleCompare = async () => {
    if (!activeList || activeList.items.length === 0) {
      notify("הוסיפו לפחות פריט אחד לרשימה לפני ההשוואה", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: activeList.items,
          stores: selectedStores,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "שגיאה בהשוואת הסל", "error");
        return;
      }
      const typed = data as ComparisonResponse;
      setResult(typed);
      const defaultPromptStore =
        typed.recommendation.cheapest?.key ??
        typed.recommendation.winner?.key ??
        typed.stores[0]?.key ??
        "shufersal";
      setPromptStore(defaultPromptStore);
      notify(`ההשוואה הושלמה תוך ${(typed.durationMs / 1000).toFixed(2)} שניות!`);
      setTimeout(() => {
        document.getElementById("results")?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    } catch {
      notify("שגיאת תקשורת בביצוע ההשוואה", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAlternative = (rowIndex: number, storeKey: StoreKey, code: string) => {
    setResult((prev) =>
      prev ? recomputeComparisonWithSelection(prev, rowIndex, storeKey, code) : prev
    );
  };

  const handlePickChainForPrompt = (storeKey: StoreKey) => {
    setPromptStore(storeKey);
    document.getElementById("agent-prompt")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white shadow-lg sm:text-sm ${
            toast.tone === "error" ? "bg-rose-600" : "bg-slate-900"
          }`}
        >
          {toast.tone === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      <main className="mx-auto max-w-5xl space-y-5 px-3 py-4 pb-16 sm:px-6 sm:py-6">
        {/* Incoming Share Link Banner */}
        {incomingShared && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-teal-500 bg-teal-50 p-4 shadow-sm">
            <div className="flex items-center gap-2.5">
              <Link2 className="h-5 w-5 shrink-0 text-teal-700" />
              <div className="text-sm">
                <span className="font-extrabold text-slate-900">
                  התקבלה רשימה משותפת: &quot;{incomingShared.name}&quot;
                </span>{" "}
                <span className="text-xs text-slate-600">
                  ({incomingShared.items.length} פריטים — נשמרת רק אצלך!)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAcceptShared}
                className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                שמור ופתח רשימה
              </button>
              <button
                type="button"
                onClick={handleDismissShared}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-100"
                aria-label="סגור"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <HeroSection meta={meta} onLoadSample={handleLoadSample} />

        {/* Short Privacy Strip (Always visible near editor) */}
        <div className="no-print flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-2 text-center text-xs font-bold text-emerald-900 sm:hidden">
          <span>🔒 הרשימות נשמרות רק על המכשיר שלך — שום דבר לא נשלח אלינו</span>
        </div>

        {hydrated && activeList ? (
          <ShoppingListEditor
            lists={lists}
            activeList={activeList}
            onSelectList={handleSelectList}
            onUpdateLists={persistLists}
            onNotify={notify}
          />
        ) : (
          <div className="no-print zolinsky-card h-44 animate-pulse bg-white" />
        )}

        <CompareControls
          selectedStores={selectedStores}
          onToggleStore={handleToggleStore}
          mode={mode}
          onChangeMode={setMode}
          itemCount={activeList?.items.length ?? 0}
          loading={loading}
          onCompare={handleCompare}
        />

        {result && (
          <>
            <ComparisonResults
              result={result}
              onSelectAlternative={handleSelectAlternative}
              onPickChainForPrompt={handlePickChainForPrompt}
            />
            <AgentPromptCard
              result={result}
              selectedStore={promptStore}
              onChangeStore={setPromptStore}
              onNotify={notify}
            />
            <PrintReportView result={result} selectedStore={promptStore} />
          </>
        )}

        <PrivacySection />
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-5xl px-4 space-y-1">
          <p className="font-bold text-slate-700">זולינסקי (Zolinsky) — השוואת סלי קניות בישראל</p>
          <p>
            המחירים מבוססים על קבצי השקיפות הציבוריים (חוק המזון). ייתכנו פערי מבצעים, משלוח או מלאי
            בזמן אמת — תמיד אמתו בעגלה לפני תשלום.
          </p>
        </div>
      </footer>
    </div>
  );
}
