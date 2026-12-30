import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { STORE_INFO, STORE_KEYS } from "./stores";
import type { CatalogItem, CatalogMeta, StoreKey } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const CATALOGS_DIR = path.join(DATA_DIR, "catalogs");
const META_PATH = path.join(DATA_DIR, "catalog-meta.json");

const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes warm cache

interface CachedCatalog {
  items: CatalogItem[];
  source: "supabase" | "snapshot";
  loadedAt: number;
}

const catalogCache = new Map<StoreKey, CachedCatalog>();
let metaCache: { meta: CatalogMeta; loadedAt: number } | null = null;

function getSupabasePublicClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function loadSnapshotCatalog(storeKey: StoreKey): CatalogItem[] {
  const filePath = path.join(CATALOGS_DIR, `${storeKey}.json.gz`);
  if (!fs.existsSync(filePath)) return [];
  const rawGz = fs.readFileSync(filePath);
  const rawJson = zlib.gunzipSync(rawGz).toString("utf-8");
  const rows = JSON.parse(rawJson) as [string, string, string, string, string, number][];
  return rows.map((r) => ({
    code: r[0] || "",
    name: r[1] || "",
    manufacturer: r[2] || "",
    unitQty: r[3] || "",
    unitMeasure: r[4] || "",
    price: Number(r[5]) || 0,
  }));
}

async function loadSupabaseCatalog(
  supabase: SupabaseClient,
  storeKey: StoreKey
): Promise<CatalogItem[] | null> {
  try {
    const pageSize = 1000;
    const all: CatalogItem[] = [];
    for (let from = 0; from < 25000; from += pageSize) {
      const { data, error } = await supabase
        .from("store_prices")
        .select("item_code,item_name,manufacturer,unit_qty,unit_measure,price")
        .eq("store_key", storeKey)
        .range(from, from + pageSize - 1);

      if (error || !data) return null;
      for (const row of data) {
        all.push({
          code: String(row.item_code || ""),
          name: String(row.item_name || ""),
          manufacturer: String(row.manufacturer || ""),
          unitQty: String(row.unit_qty || ""),
          unitMeasure: String(row.unit_measure || ""),
          price: Number(row.price) || 0,
        });
      }
      if (data.length < pageSize) break;
    }
    return all.length > 0 ? all : null;
  } catch {
    return null;
  }
}

export async function getPublicCatalog(
  storeKey: StoreKey
): Promise<{ items: CatalogItem[]; source: "supabase" | "snapshot" }> {
  const now = Date.now();
  const cached = catalogCache.get(storeKey);
  if (cached && now - cached.loadedAt < CACHE_TTL_MS) {
    return { items: cached.items, source: cached.source };
  }

  const supabase = getSupabasePublicClient();
  if (supabase) {
    const supaItems = await loadSupabaseCatalog(supabase, storeKey);
    if (supaItems && supaItems.length > 0) {
      catalogCache.set(storeKey, {
        items: supaItems,
        source: "supabase",
        loadedAt: now,
      });
      return { items: supaItems, source: "supabase" };
    }
  }

  const snapItems = loadSnapshotCatalog(storeKey);
  catalogCache.set(storeKey, {
    items: snapItems,
    source: "snapshot",
    loadedAt: now,
  });
  return { items: snapItems, source: "snapshot" };
}

export async function getPublicCatalogMeta(): Promise<CatalogMeta> {
  const now = Date.now();
  if (metaCache && now - metaCache.loadedAt < CACHE_TTL_MS) {
    return metaCache.meta;
  }

  const supabase = getSupabasePublicClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("catalog_sync_meta")
        .select("store_key,store_label,item_count,synced_at,source_status");
      if (!error && data && data.length > 0) {
        const stores: CatalogMeta["stores"] = {};
        let total = 0;
        let latest = "";
        for (const row of data) {
          const syncedAt = String(row.synced_at || "");
          if (syncedAt > latest) latest = syncedAt;
          const count = Number(row.item_count) || 0;
          total += count;
          stores[String(row.store_key)] = {
            label: String(row.store_label || row.store_key),
            item_count: count,
            source_status: String(row.source_status || "ok"),
            synced_at: syncedAt,
          };
        }
        const meta: CatalogMeta = {
          schema_version: 1,
          synced_at: latest || new Date().toISOString(),
          total_items: total,
          data_source: "supabase",
          stores,
        };
        metaCache = { meta, loadedAt: now };
        return meta;
      }
    } catch {
      // Fallback seamlessly to bundled snapshot
    }
  }

  if (fs.existsSync(META_PATH)) {
    const raw = JSON.parse(fs.readFileSync(META_PATH, "utf-8")) as Omit<
      CatalogMeta,
      "data_source"
    >;
    const meta: CatalogMeta = { ...raw, data_source: "snapshot" };
    metaCache = { meta, loadedAt: now };
    return meta;
  }

  const fallbackMeta: CatalogMeta = {
    schema_version: 1,
    synced_at: "",
    total_items: 0,
    data_source: "snapshot",
    stores: Object.fromEntries(
      STORE_KEYS.map((k) => [
        k,
        {
          label: STORE_INFO[k].label,
          item_count: 0,
          source_status: "missing",
          synced_at: "",
        },
      ])
    ),
  };
  return fallbackMeta;
}

export async function suggestPublicProducts(
  query: string,
  limit = 8
): Promise<{ name: string; barcode: string; manufacturer: string }[]> {
  const clean = query.trim().toLowerCase();
  if (clean.length < 2) return [];

  // Use Shufersal (largest catalog) + Victory for broad autocomplete coverage
  const primary = await getPublicCatalog("shufersal");
  const secondary = primary.items.length < 1000 ? await getPublicCatalog("carrefour") : null;
  const pool = secondary ? [...primary.items, ...secondary.items] : primary.items;

  const seen = new Set<string>();
  const prefixMatches: { name: string; barcode: string; manufacturer: string }[] = [];
  const containsMatches: { name: string; barcode: string; manufacturer: string }[] = [];

  for (const item of pool) {
    const lower = item.name.toLowerCase();
    if (!lower.includes(clean)) continue;
    const key = lower.trim();
    if (seen.has(key)) continue;
    seen.add(key);

    const record = {
      name: item.name,
      barcode: item.code,
      manufacturer: item.manufacturer,
    };

    if (lower.startsWith(clean)) {
      prefixMatches.push(record);
    } else {
      containsMatches.push(record);
    }
    if (prefixMatches.length >= limit) break;
  }

  return [...prefixMatches, ...containsMatches].slice(0, limit);
}
