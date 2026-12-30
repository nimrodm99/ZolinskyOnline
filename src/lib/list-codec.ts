import { deflateSync, inflateSync } from "fflate";
import type { ItemUnit, SavedShoppingList, ShoppingItem } from "./types";

const ALLOWED_UNITS: ItemUnit[] = ["יח'", 'ק"ג', "מארז", "ליטר", "גרם"];

function safeUnit(u: unknown): ItemUnit {
  if (typeof u === "string" && (ALLOWED_UNITS as string[]).includes(u)) {
    return u as ItemUnit;
  }
  return "יח'";
}

function makeId(): string {
  return `it_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export interface ExportBundle {
  app: "zolinsky";
  version: 1;
  exportedAt: string;
  lists: SavedShoppingList[];
}

export function exportListsJson(lists: SavedShoppingList[]): string {
  const bundle: ExportBundle = {
    app: "zolinsky",
    version: 1,
    exportedAt: new Date().toISOString(),
    lists,
  };
  return JSON.stringify(bundle, null, 2);
}

function normalizeItem(raw: unknown): ShoppingItem | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === "string" ? obj.name.trim() : "";
  if (!name) return null;
  const qtyNum = Number(obj.qty);
  const qty = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.min(999, qtyNum) : 1;
  return {
    id: typeof obj.id === "string" && obj.id.trim() ? obj.id : makeId(),
    name: name.slice(0, 120),
    qty,
    unit: safeUnit(obj.unit),
    ...(typeof obj.query === "string" && obj.query.trim()
      ? { query: obj.query.trim().slice(0, 120) }
      : {}),
    ...(typeof obj.barcode === "string" && obj.barcode.trim()
      ? { barcode: obj.barcode.trim().slice(0, 32) }
      : {}),
    ...(typeof obj.note === "string" && obj.note.trim()
      ? { note: obj.note.trim().slice(0, 120) }
      : {}),
  };
}

export function parseImportedListsJson(jsonText: string): SavedShoppingList[] {
  const parsed: unknown = JSON.parse(jsonText);

  // Accept full ExportBundle, array of lists, or raw array of items (like Titinsky shopping_list_24.json)
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.lists)) {
      const lists: SavedShoppingList[] = [];
      for (const rawList of obj.lists) {
        if (!rawList || typeof rawList !== "object") continue;
        const lObj = rawList as Record<string, unknown>;
        const items = Array.isArray(lObj.items)
          ? lObj.items.map(normalizeItem).filter((x): x is ShoppingItem => x !== null)
          : [];
        if (items.length === 0) continue;
        lists.push({
          id: `lst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          name:
            typeof lObj.name === "string" && lObj.name.trim()
              ? lObj.name.trim().slice(0, 80)
              : "רשימה מיובאת",
          items,
          updatedAt: new Date().toISOString(),
        });
      }
      if (lists.length > 0) return lists;
    }
    if (Array.isArray(obj.items)) {
      const items = obj.items.map(normalizeItem).filter((x): x is ShoppingItem => x !== null);
      if (items.length > 0) {
        return [
          {
            id: `lst_${Date.now().toString(36)}`,
            name:
              typeof obj.name === "string" && obj.name.trim()
                ? obj.name.trim().slice(0, 80)
                : "רשימה מיובאת",
            items,
            updatedAt: new Date().toISOString(),
          },
        ];
      }
    }
  }

  if (Array.isArray(parsed)) {
    const items = parsed.map(normalizeItem).filter((x): x is ShoppingItem => x !== null);
    if (items.length > 0) {
      return [
        {
          id: `lst_${Date.now().toString(36)}`,
          name: "רשימה מיובאת",
          items,
          updatedAt: new Date().toISOString(),
        },
      ];
    }
  }

  throw new Error("לא נמצאו רשימות קניות תקינות בקובץ.");
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const b64 = padded + "=".repeat(padLen);
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

/**
 * Compact URL-hash codec: #list=<base64url(deflate(json))>
 * Because it lives in the URL fragment (#), shared lists never even touch server logs!
 */
export function encodeListToShareHash(list: SavedShoppingList): string {
  const compact = {
    v: 1,
    n: list.name.slice(0, 60),
    i: list.items.map((it) => [
      it.name.slice(0, 90),
      it.qty,
      it.unit,
      it.barcode || "",
      it.query && it.query !== it.name ? it.query.slice(0, 90) : "",
    ]),
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(compact));
  const compressed = deflateSync(jsonBytes, { level: 9 });
  return `list=${bytesToBase64Url(compressed)}`;
}

export function decodeListFromShareHash(hashOrSearch: string): SavedShoppingList | null {
  try {
    const cleaned = hashOrSearch.replace(/^[#?]+/, "");
    const params = new URLSearchParams(cleaned);
    const payload = params.get("list");
    if (!payload) return null;

    const compressed = base64UrlToBytes(payload);
    const decompressed = inflateSync(compressed);
    const jsonText = new TextDecoder().decode(decompressed);
    const data = JSON.parse(jsonText) as {
      v?: number;
      n?: string;
      i?: [string, number, string, string?, string?][];
    };

    if (!Array.isArray(data.i) || data.i.length === 0) return null;

    const items: ShoppingItem[] = data.i
      .filter((row) => Array.isArray(row) && typeof row[0] === "string" && row[0].trim())
      .map((row) => {
        const name = row[0].trim().slice(0, 120);
        const qtyNum = Number(row[1]);
        const qty = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.min(999, qtyNum) : 1;
        const unit = safeUnit(row[2]);
        const barcode = row[3]?.trim() || undefined;
        const query = row[4]?.trim() || undefined;
        return {
          id: makeId(),
          name,
          qty,
          unit,
          ...(barcode ? { barcode } : {}),
          ...(query ? { query } : {}),
        };
      });

    if (items.length === 0) return null;
    return {
      id: `lst_${Date.now().toString(36)}_shared`,
      name: (data.n?.trim() || "רשימה משותפת").slice(0, 80),
      items,
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
