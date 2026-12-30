export type StoreKey =
  | "shufersal"
  | "victory"
  | "rami_levy"
  | "carrefour"
  | "hatzi_hinam";

export type ComparisonMode = "super_fast" | "fast";

export type ItemUnit = "יח'" | 'ק"ג' | "מארז" | "ליטר" | "גרם";

export interface ShoppingItem {
  id: string;
  name: string;
  qty: number;
  unit: ItemUnit;
  query?: string;
  barcode?: string;
  note?: string;
}

export interface SavedShoppingList {
  id: string;
  name: string;
  items: ShoppingItem[];
  updatedAt: string;
}

export interface CatalogItem {
  code: string;
  name: string;
  manufacturer: string;
  unitQty: string;
  unitMeasure: string;
  price: number;
}

export interface MatchedItemOption {
  code: string;
  name: string;
  manufacturer: string;
  unitQty: string;
  unitMeasure: string;
  unitPrice: number;
  linePrice: number;
  score: number;
  matchType: "barcode" | "exact" | "token" | "synonym";
}

export interface ItemStoreResult {
  status: "in_stock" | "not_found";
  unitPrice: number | null;
  linePrice: number | null;
  matchedName: string | null;
  manufacturer?: string;
  unitMeasure?: string;
  barcode?: string;
  score?: number;
  matchType?: MatchedItemOption["matchType"];
  alternatives?: MatchedItemOption[];
  selectedCode?: string | null;
}

export interface ComparedRow {
  index: number;
  itemId: string;
  name: string;
  qty: number;
  unit: ItemUnit;
  barcode?: string;
  stores: Partial<Record<StoreKey, ItemStoreResult>>;
}

export interface StoreSummary {
  storeKey: StoreKey;
  label: string;
  foundCount: number;
  totalItems: number;
  missingCount: number;
  missingItems: string[];
  subtotal: number;
  deliveryFee: number;
  totalPayable: number;
}

export interface RecommendationRow {
  rank: number;
  key: StoreKey;
  label: string;
  found: number;
  totalItems: number;
  missing: number;
  missingItems: string[];
  penalty: number;
  subtotal: number;
  deliveryFee: number;
  price: number | null;
  priceScore: number;
  goodsQuality: number;
  serviceQuality: number;
  source: string;
  totalScore: number;
  isCheapest: boolean;
  isRecommended: boolean;
  savingsVsMax: number;
  savingsVsAvg: number;
}

export interface CatalogStoreMeta {
  label: string;
  item_count: number;
  source_status: string;
  size_kb?: number;
  synced_at: string;
}

export interface CatalogMeta {
  schema_version: number;
  synced_at: string;
  total_items: number;
  data_source: "supabase" | "snapshot";
  stores: Record<string, CatalogStoreMeta>;
}

export interface ComparisonResponse {
  mode: ComparisonMode;
  durationMs: number;
  dataSource: "supabase" | "snapshot";
  dataUpdatedAt: string | null;
  comparedAt: string;
  stores: { key: StoreKey; label: string }[];
  rows: ComparedRow[];
  summaries: Record<StoreKey, StoreSummary>;
  recommendation: {
    weights: {
      price: number;
      goods: number;
      service: number;
      penalty: number;
    };
    rows: RecommendationRow[];
    winner: RecommendationRow | null;
    cheapest: RecommendationRow | null;
    maxSavingsAmount: number;
    maxSavingsPercent: number;
    mostExpensiveLabel: string | null;
    mostExpensivePrice: number | null;
  };
}
