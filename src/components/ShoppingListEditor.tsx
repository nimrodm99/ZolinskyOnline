"use client";

import { useState, useEffect, useRef } from "react";
import {
  ClipboardPaste,
  Download,
  FileUp,
  Link2,
  ListPlus,
  Minus,
  Plus,
  Trash2,
  X,
  Check,
  Pencil,
} from "lucide-react";
import { createItemId, createListId, parseBulkListText } from "@/lib/local-lists";
import { encodeListToShareHash, exportListsJson, parseImportedListsJson } from "@/lib/list-codec";
import type { ItemUnit, SavedShoppingList, ShoppingItem } from "@/lib/types";

const UNITS: ItemUnit[] = ["יח'", 'ק"ג', "מארז", "ליטר", "גרם"];

interface SuggestItem {
  name: string;
  barcode: string;
  manufacturer: string;
}

interface ShoppingListEditorProps {
  lists: SavedShoppingList[];
  activeList: SavedShoppingList;
  onSelectList: (id: string) => void;
  onUpdateLists: (lists: SavedShoppingList[], nextActiveId?: string) => void;
  onNotify: (msg: string, tone?: "ok" | "error") => void;
}

export function ShoppingListEditor({
  lists,
  activeList,
  onSelectList,
  onUpdateLists,
  onNotify,
}: ShoppingListEditorProps) {
  const [newName, setNewName] = useState("");
  const [newQty, setNewQty] = useState(1);
  const [newUnit, setNewUnit] = useState<ItemUnit>("יח'");
  const [newBarcode, setNewBarcode] = useState("");
  const [suggestions, setSuggestions] = useState<SuggestItem[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [renameDraft, setRenameDraft] = useState(activeList.name);
  const [copiedShare, setCopiedShare] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setRenameDraft(activeList.name);
  }, [activeList.name]);

  // Autocomplete public product names
  useEffect(() => {
    const q = newName.trim();
    if (q.length < 2 || !showSuggest) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      suggestAbortRef.current?.abort();
      const ctrl = new AbortController();
      suggestAbortRef.current = ctrl;
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions?: SuggestItem[] };
        setSuggestions(data.suggestions ?? []);
      } catch {
        // Ignore abort errors
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [newName, showSuggest]);

  const updateActiveItems = (nextItems: ShoppingItem[]) => {
    const updated = lists.map((l) =>
      l.id === activeList.id
        ? { ...l, items: nextItems, updatedAt: new Date().toISOString() }
        : l
    );
    onUpdateLists(updated);
  };

  const handleAddItem = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const item: ShoppingItem = {
      id: createItemId(),
      name: trimmed,
      qty: newQty > 0 ? newQty : 1,
      unit: newUnit,
      query: trimmed,
      ...(newBarcode.trim() ? { barcode: newBarcode.trim() } : {}),
    };
    updateActiveItems([...activeList.items, item]);
    setNewName("");
    setNewQty(1);
    setNewBarcode("");
    setSuggestions([]);
    setShowSuggest(false);
  };

  const handleQtyDelta = (id: string, delta: number) => {
    const next = activeList.items.map((it) => {
      if (it.id !== id) return it;
      const step = it.unit === 'ק"ג' ? 0.5 : 1;
      const val = Math.round((it.qty + delta * step) * 100) / 100;
      return { ...it, qty: Math.max(step, val) };
    });
    updateActiveItems(next);
  };

  const handleRemoveItem = (id: string) => {
    updateActiveItems(activeList.items.filter((it) => it.id !== id));
  };

  const handleCreateList = () => {
    const next: SavedShoppingList = {
      id: createListId(),
      name: `רשימה ${lists.length + 1}`,
      items: [],
      updatedAt: new Date().toISOString(),
    };
    onUpdateLists([...lists, next], next.id);
    onNotify("נוצרה רשימה חדשה שנשמרת רק במכשיר שלך");
  };

  const handleDeleteList = () => {
    if (lists.length <= 1) {
      updateActiveItems([]);
      onNotify("הרשימה רוקנה");
      return;
    }
    const remaining = lists.filter((l) => l.id !== activeList.id);
    onUpdateLists(remaining, remaining[0].id);
    onNotify("הרשימה נמחקה מהמכשיר");
  };

  const handleSaveRename = () => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      const updated = lists.map((l) =>
        l.id === activeList.id
          ? { ...l, name: trimmed, updatedAt: new Date().toISOString() }
          : l
      );
      onUpdateLists(updated);
    }
    setEditingName(false);
  };

  const handleExport = () => {
    const json = exportListsJson(lists);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zolinsky-lists-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    onNotify("הקובץ יוצא לגיבוי מקומי");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedListsJson(text);
      const next = [...lists, ...imported];
      onUpdateLists(next, imported[0].id);
      onNotify(`יובאו ${imported.length} רשימות בהצלחה`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "שגיאה בייבוא הקובץ — ודאו שזה קובץ JSON תקין",
        "error"
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleCopyShareLink = async () => {
    if (activeList.items.length === 0) {
      onNotify("הוסיפו פריטים לפני יצירת קישור שיתוף", "error");
      return;
    }
    const hash = encodeListToShareHash(activeList);
    const shareUrl = `${window.location.origin}${window.location.pathname}#${hash}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
      onNotify("קישור השיתוף הועתק! הנתונים מקודדים בקישור עצמו ולא נשמרים אצלנו");
    } catch {
      onNotify("לא ניתן להעתיק אוטומטית — נסו ידנית", "error");
    }
  };

  const handleBulkImport = () => {
    const parsed = parseBulkListText(bulkText);
    if (parsed.length === 0) {
      onNotify("לא נמצאו שורות להוספה", "error");
      return;
    }
    updateActiveItems([...activeList.items, ...parsed]);
    setBulkText("");
    setShowBulkModal(false);
    onNotify(`נוספו ${parsed.length} פריטים לרשימה`);
  };

  return (
    <section className="no-print zolinsky-card p-4 sm:p-5">
      {/* Header & List Tabs */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">1. רשימת הקניות שלך</h2>
          <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800">
            {activeList.items.length} פריטים
          </span>
        </div>

        {/* Backup / Export / Import / Share Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-teal-700" />
            הדבקה מהירה
          </button>
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {copiedShare ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Link2 className="h-3.5 w-3.5 text-teal-700" />
            )}
            {copiedShare ? "הועתק!" : "קישור שיתוף"}
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-teal-700" />
            ייצוא
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <FileUp className="h-3.5 w-3.5 text-teal-700" />
            ייבוא
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {/* Saved List Tabs */}
      <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {lists.map((l) => {
          const isActive = l.id === activeList.id;
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => onSelectList(l.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                isActive
                  ? "bg-teal-700 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {l.name} ({l.items.length})
            </button>
          );
        })}
        <button
          type="button"
          onClick={handleCreateList}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-teal-400 px-3 py-1 text-xs font-bold text-teal-700 hover:bg-teal-50"
        >
          <ListPlus className="h-3.5 w-3.5" />
          רשימה חדשה
        </button>
      </div>

      {/* Rename / Delete active list */}
      <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
        {editingName ? (
          <div className="flex flex-1 items-center gap-2">
            <input
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSaveRename()}
              className="flex-1 rounded-lg border border-teal-400 bg-white px-2.5 py-1 text-xs font-semibold outline-none"
              autoFocus
            />
            <button
              type="button"
              onClick={handleSaveRename}
              className="rounded-lg bg-teal-700 px-2.5 py-1 font-bold text-white"
            >
              שמור
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 font-bold text-slate-700">
            <span>{activeList.name}</span>
            <button
              type="button"
              onClick={() => setEditingName(true)}
              className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              title="שנה שם רשימה"
              aria-label="שנה שם רשימה"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={handleDeleteList}
          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {lists.length > 1 ? "מחק רשימה" : "נקה רשימה"}
        </button>
      </div>

      {/* Add Item Form */}
      <form onSubmit={handleAddItem} className="relative mb-4 grid gap-2 sm:grid-cols-[1fr_92px_92px_auto]">
        <div className="relative">
          <input
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              setNewBarcode("");
              setShowSuggest(true);
            }}
            onFocus={() => setShowSuggest(true)}
            onBlur={() => setTimeout(() => setShowSuggest(false), 180)}
            placeholder="הוסיפו מוצר (לדוגמה: חלב 3% תנובה, קוטג', מלפפון...)"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
          />
          {showSuggest && suggestions.length > 0 && (
            <ul className="absolute right-0 left-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
              {suggestions.map((s) => (
                <li key={`${s.barcode}-${s.name}`}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setNewName(s.name);
                      setNewBarcode(s.barcode);
                      setShowSuggest(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-right text-xs hover:bg-teal-50"
                  >
                    <span className="font-semibold text-slate-800">{s.name}</span>
                    {s.manufacturer && (
                      <span className="shrink-0 text-[11px] text-slate-500">{s.manufacturer}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <input
          type="number"
          min="0.1"
          max="999"
          step="any"
          value={newQty}
          onChange={(e) => setNewQty(Number(e.target.value) || 1)}
          aria-label="כמות"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-center text-sm font-bold outline-none focus:border-teal-600"
        />

        <select
          value={newUnit}
          onChange={(e) => setNewUnit(e.target.value as ItemUnit)}
          aria-label="יחידה"
          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm font-semibold outline-none focus:border-teal-600"
        >
          {UNITS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>

        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-teal-800 active:scale-95"
        >
          <Plus className="h-4 w-4" />
          הוסף
        </button>
      </form>

      {/* Items List */}
      {activeList.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
          <p className="text-sm font-bold text-slate-700">הרשימה ריקה כרגע</p>
          <p className="mt-1 text-xs text-slate-500">
            הוסיפו מוצרים למעלה, הדביקו רשימה מוואטסאפ, או לחצו על ״טען רשימה לדוגמה״.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {activeList.items.map((item, idx) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 px-3 py-2.5 transition hover:bg-slate-50/70"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-900">{item.name}</div>
                  {item.barcode && (
                    <div className="text-[10px] font-medium text-slate-400">ברקוד {item.barcode}</div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => handleQtyDelta(item.id, -1)}
                    className="p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                    aria-label="הפחת כמות"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[52px] px-1 text-center text-xs font-bold text-slate-900">
                    {item.qty} {item.unit}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleQtyDelta(item.id, 1)}
                    className="p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                    aria-label="הגדל כמות"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveItem(item.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="מחק פריט"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Bulk Paste Modal */}
      {showBulkModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setShowBulkModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">הדבקה מהירה של רשימה</h3>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-2 text-xs text-slate-600">
              הדביקו פריט בכל שורה (לדוגמה מוואטסאפ או מהפתקים). זולינסקי יזהה אוטומטית כמויות ויחידות:
            </p>
            <textarea
              rows={7}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"2 חלב 3% תנובה\nמלפפון 1.5 ק\"ג\nקוטג' 5% x4\n- לחמניות אנג'ל"}
              className="w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-teal-600"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                ביטול
              </button>
              <button
                type="button"
                onClick={handleBulkImport}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                הוסף לרשימה
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
