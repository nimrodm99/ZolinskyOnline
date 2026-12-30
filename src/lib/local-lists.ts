import type { ItemUnit, SavedShoppingList, ShoppingItem } from "./types";

const DB_NAME = "zolinsky_db";
const DB_VERSION = 1;
const STORE_NAME = "shopping_lists";
const RECORD_KEY = "lists_v1";
const LS_KEY = "zolinsky:lists:v1";
const ACTIVE_KEY = "zolinsky:active-list-id:v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open error"));
  });
}

function readLocalStorage(): SavedShoppingList[] | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedShoppingList[]) : null;
  } catch {
    return null;
  }
}

function writeLocalStorage(lists: SavedShoppingList[]): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(LS_KEY, JSON.stringify(lists));
  } catch {
    // Ignore quota errors
  }
}

export async function loadListsFromDevice(): Promise<SavedShoppingList[]> {
  try {
    const db = await openDb();
    const result = await new Promise<SavedShoppingList[] | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (result && result.length > 0) return result;
  } catch {
    // Transparent fallback to localStorage
  }
  return readLocalStorage() ?? [];
}

export async function saveListsToDevice(lists: SavedShoppingList[]): Promise<void> {
  // Always mirror to localStorage as synchronous backup for fast boot/fallback
  writeLocalStorage(lists);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(lists, RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // localStorage backup already saved
  }
}

export function loadActiveListId(): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function saveActiveListId(id: string): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // Ignore
  }
}

export function createItemId(): string {
  return `it_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createListId(): string {
  return `lst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Sample realistic Israeli family shopping list for 1-tap onboarding.
 */
export function createSampleList(): SavedShoppingList {
  const sample: Omit<ShoppingItem, "id">[] = [
    { name: "חלב 3% בקרטון 1 ליטר תנובה", qty: 2, unit: "יח'", query: "חלב 3% קרטון 1 ליטר תנובה", barcode: "7290004131074" },
    { name: "קוטג' 5% תנובה (250ג)", qty: 4, unit: "יח'", query: "קוטג 5% 250 תנובה", barcode: "7290004127329" },
    { name: "גבינה לבנה 5% תנובה (250ג)", qty: 1, unit: "יח'", query: "גבינה לבנה 5% 250 תנובה", barcode: "7290000048185" },
    { name: "גבינה צהובה עמק 28% (400ג)", qty: 2, unit: "יח'", query: "עמק 28% 400", barcode: "7290000057118" },
    { name: "חזה עוף טרי", qty: 1, unit: 'ק"ג', query: "חזה עוף טרי" },
    { name: "מלפפון", qty: 1, unit: 'ק"ג', query: "מלפפון" },
    { name: "עגבניה מגי", qty: 1, unit: 'ק"ג', query: "עגבניה מגי", barcode: "7290101501237" },
    { name: "פלפל אדום", qty: 1.5, unit: 'ק"ג', query: "פלפל אדום" },
    { name: "קרקר זהב אסם", qty: 2, unit: "יח'", query: "קרקר זהב אסם 150", barcode: "7290000074375" },
    { name: "סודה קינלי מארז", qty: 1, unit: "מארז", query: "סודה קינלי 500 12", barcode: "7290110116774" },
    { name: "לחמניות רכות אנג'ל", qty: 1, unit: "מארז", query: "לחמניות אנגל 450", barcode: "7290002065555" },
    { name: "כרובית מוקפאת", qty: 2, unit: "יח'", query: "כרובית מוקפאת 800", barcode: "7290000104744" },
  ];

  return {
    id: createListId(),
    name: "סל שבועי לדוגמה",
    items: sample.map((s) => ({ ...s, id: createItemId() })),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Parse pasted Hebrew grocery text (from WhatsApp, Notes, etc.) into ShoppingItems.
 */
export function parseBulkListText(text: string): ShoppingItem[] {
  const lines = text
    .split(/\r?\n/)
    // Strip bullet/checkbox or numbered list prefix like "1. " or "2) " or "- ", NOT bare quantities like "2 חלב"
    .map((l) => l.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)/, "").trim())
    .filter(Boolean);

  const items: ShoppingItem[] = [];

  for (const rawLine of lines) {
    let name = rawLine;
    let qty = 1;
    let unit: ItemUnit = "יח'";

    // Pattern: trailing quantity like "(2 יח')" or "1.5 ק\"ג" or "x3"
    const trailKg = name.match(/\s+(\d+(?:\.\d+)?)\s*(ק"ג|קג|קילו)\s*$/);
    const trailLiter = name.match(/\s+(\d+(?:\.\d+)?)\s*(ליטר|ל')\s*$/);
    const trailPack = name.match(/\s+(\d+(?:\.\d+)?)\s*(מארז|מארזים|שישייה|שמינייה)\s*$/);
    const trailX = name.match(/\s+[xX×](\d+(?:\.\d+)?)\s*$/);
    const leadQty = name.match(/^(\d+(?:\.\d+)?)\s+(?:(ק"ג|קג|קילו|ליטר|מארז|יח')\s+)?(.+)$/);

    if (trailKg) {
      qty = Number(trailKg[1]);
      unit = 'ק"ג';
      name = name.slice(0, trailKg.index).trim();
    } else if (trailLiter) {
      qty = Number(trailLiter[1]);
      unit = "ליטר";
      name = name.slice(0, trailLiter.index).trim();
    } else if (trailPack) {
      qty = Number(trailPack[1]);
      unit = "מארז";
      name = name.slice(0, trailPack.index).trim();
    } else if (trailX) {
      qty = Number(trailX[1]);
      name = name.slice(0, trailX.index).trim();
    } else if (leadQty) {
      const parsedQty = Number(leadQty[1]);
      if (parsedQty > 0 && parsedQty <= 100) {
        qty = parsedQty;
        if (leadQty[2]) {
          if (["ק\"ג", "קג", "קילו"].includes(leadQty[2])) unit = 'ק"ג';
          else if (leadQty[2] === "ליטר") unit = "ליטר";
          else if (leadQty[2] === "מארז") unit = "מארז";
        }
        name = leadQty[3].trim();
      }
    }

    if (!name) continue;
    items.push({
      id: createItemId(),
      name: name.slice(0, 120),
      qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
      unit,
      query: name.slice(0, 120),
    });
  }

  return items;
}
