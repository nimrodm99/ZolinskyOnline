import { NextRequest, NextResponse } from "next/server";
import { matchItemFast, matchItemSuperFast } from "@/lib/matcher";
import { getPublicCatalog, getPublicCatalogMeta } from "@/lib/price-source";
import { buildSummariesAndRecommendation } from "@/lib/recommendation";
import { STORE_INFO, STORE_KEYS, isValidStoreKey } from "@/lib/stores";
import type {
  ComparedRow,
  ComparisonMode,
  ComparisonResponse,
  ItemStoreResult,
  ItemUnit,
  ShoppingItem,
  StoreKey,
} from "@/lib/types";

export const runtime = "nodejs";

const ALLOWED_UNITS = new Set<ItemUnit>(["יח'", 'ק"ג', "מארז", "ליטר", "גרם"]);

function sanitizeItems(raw: unknown): ShoppingItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ShoppingItem[] = [];
  for (let i = 0; i < Math.min(raw.length, 200); i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    if (!name) continue;
    const qtyNum = Number(obj.qty);
    const qty = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.min(999, qtyNum) : 1;
    const unitRaw = typeof obj.unit === "string" ? obj.unit : "יח'";
    const unit: ItemUnit = ALLOWED_UNITS.has(unitRaw as ItemUnit)
      ? (unitRaw as ItemUnit)
      : "יח'";

    items.push({
      id: typeof obj.id === "string" && obj.id ? obj.id : `item_${i + 1}`,
      name: name.slice(0, 120),
      qty,
      unit,
      query:
        typeof obj.query === "string" && obj.query.trim()
          ? obj.query.trim().slice(0, 120)
          : name.slice(0, 120),
      ...(typeof obj.barcode === "string" && obj.barcode.trim()
        ? { barcode: obj.barcode.trim().slice(0, 32) }
        : {}),
    });
  }
  return items;
}

/**
 * Stateless price comparison endpoint.
 * Reads PUBLIC transparency price data only; NEVER stores or logs user shopping lists.
 */
export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    const body = (await req.json()) as {
      items?: unknown;
      stores?: unknown;
      mode?: unknown;
    };

    const items = sanitizeItems(body.items);
    if (items.length === 0) {
      return NextResponse.json(
        { error: "נא להוסיף לפחות פריט אחד לרשימת הקניות." },
        { status: 400 }
      );
    }

    const rawStores = Array.isArray(body.stores) ? body.stores : STORE_KEYS;
    const storeKeys = rawStores
      .filter((s): s is string => typeof s === "string")
      .filter(isValidStoreKey);
    const selectedStores: StoreKey[] = storeKeys.length > 0 ? storeKeys : STORE_KEYS;

    const mode: ComparisonMode = body.mode === "fast" ? "fast" : "super_fast";

    // Load public catalogs in parallel (cached in memory on warm invocations)
    const [catalogEntries, meta] = await Promise.all([
      Promise.all(
        selectedStores.map(async (storeKey) => {
          const res = await getPublicCatalog(storeKey);
          return [storeKey, res] as const;
        })
      ),
      getPublicCatalogMeta(),
    ]);

    let dataSource: "supabase" | "snapshot" = "snapshot";
    const catalogs = new Map<StoreKey, Awaited<ReturnType<typeof getPublicCatalog>>["items"]>();
    for (const [storeKey, res] of catalogEntries) {
      catalogs.set(storeKey, res.items);
      if (res.source === "supabase") dataSource = "supabase";
    }

    const rows: ComparedRow[] = items.map((item, idx) => {
      const searchQuery = item.query || item.name;
      const storeResults: Partial<Record<StoreKey, ItemStoreResult>> = {};

      for (const storeKey of selectedStores) {
        const catalog = catalogs.get(storeKey) ?? [];
        if (mode === "super_fast") {
          const match = matchItemSuperFast(catalog, searchQuery, item.qty, item.barcode);
          if (!match) {
            storeResults[storeKey] = {
              status: "not_found",
              unitPrice: null,
              linePrice: null,
              matchedName: null,
            };
          } else {
            storeResults[storeKey] = {
              status: "in_stock",
              unitPrice: match.unitPrice,
              linePrice: match.linePrice,
              matchedName: match.name,
              manufacturer: match.manufacturer,
              unitMeasure: match.unitMeasure,
              barcode: match.code,
              score: match.score,
              matchType: match.matchType,
              selectedCode: match.code,
            };
          }
        } else {
          const options = matchItemFast(catalog, searchQuery, item.qty, item.barcode, 3);
          const best = options[0];
          if (!best) {
            storeResults[storeKey] = {
              status: "not_found",
              unitPrice: null,
              linePrice: null,
              matchedName: null,
              alternatives: [],
            };
          } else {
            storeResults[storeKey] = {
              status: "in_stock",
              unitPrice: best.unitPrice,
              linePrice: best.linePrice,
              matchedName: best.name,
              manufacturer: best.manufacturer,
              unitMeasure: best.unitMeasure,
              barcode: best.code,
              score: best.score,
              matchType: best.matchType,
              alternatives: options,
              selectedCode: best.code,
            };
          }
        }
      }

      return {
        index: idx + 1,
        itemId: item.id,
        name: item.name,
        qty: item.qty,
        unit: item.unit,
        ...(item.barcode ? { barcode: item.barcode } : {}),
        stores: storeResults,
      };
    });

    const { summaries, recommendation } = buildSummariesAndRecommendation(
      selectedStores,
      rows
    );

    const response: ComparisonResponse = {
      mode,
      durationMs: Math.round(performance.now() - startedAt),
      dataSource,
      dataUpdatedAt: meta.synced_at || null,
      comparedAt: new Date().toISOString(),
      stores: selectedStores.map((key) => ({
        key,
        label: STORE_INFO[key].label,
      })),
      rows,
      summaries,
      recommendation,
    };

    return NextResponse.json(response, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Compare API error:", err);
    return NextResponse.json(
      { error: "אירעה שגיאה בהשוואת הסל. נסו שוב." },
      { status: 500 }
    );
  }
}
