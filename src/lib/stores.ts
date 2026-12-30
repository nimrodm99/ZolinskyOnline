import rawRatings from "../../store_ratings.json";
import type { StoreKey } from "./types";

export interface StoreInfo {
  key: StoreKey;
  label: string;
  url: string;
  defaultDeliveryFee: number;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  goodsQuality: number;
  serviceQuality: number;
  source: string;
  notes: string;
}

interface RawRatingsFile {
  weights?: {
    price?: number;
    goods_quality?: number;
    service_quality?: number;
  };
  stores?: Record<
    string,
    {
      label?: string;
      goods_quality?: number;
      service_quality?: number;
      source?: string;
      notes?: string;
    }
  >;
}

const typedRatings = rawRatings as RawRatingsFile;

export const RATING_WEIGHTS = {
  price: typedRatings.weights?.price ?? 0.5,
  goodsQuality: typedRatings.weights?.goods_quality ?? 0.25,
  serviceQuality: typedRatings.weights?.service_quality ?? 0.25,
  missingPenaltyPerItem: 0.35,
};

export const STORE_KEYS: StoreKey[] = [
  "shufersal",
  "victory",
  "rami_levy",
  "carrefour",
  "hatzi_hinam",
];

export const DEFAULT_DELIVERY_FEE = 35.9;

const BASE_STORE_META: Record<
  StoreKey,
  Omit<StoreInfo, "goodsQuality" | "serviceQuality" | "source" | "notes">
> = {
  shufersal: {
    key: "shufersal",
    label: "שופרסל",
    url: "https://www.shufersal.co.il/online/he/",
    defaultDeliveryFee: 35.9,
    accentColor: "#dc2626",
    badgeBg: "#fef2f2",
    badgeText: "#b91c1c",
  },
  victory: {
    key: "victory",
    label: "ויקטורי",
    url: "https://www.victoryonline.co.il/",
    defaultDeliveryFee: 29.9,
    accentColor: "#2563eb",
    badgeBg: "#eff6ff",
    badgeText: "#1d4ed8",
  },
  rami_levy: {
    key: "rami_levy",
    label: "רמי לוי",
    url: "https://www.rami-levy.co.il/he/online/market",
    defaultDeliveryFee: 35.9,
    accentColor: "#ea580c",
    badgeBg: "#fff7ed",
    badgeText: "#c2410c",
  },
  carrefour: {
    key: "carrefour",
    label: "קרפור",
    url: "https://www.carrefour.co.il/",
    defaultDeliveryFee: 29.9,
    accentColor: "#0284c7",
    badgeBg: "#f0f9ff",
    badgeText: "#0369a1",
  },
  hatzi_hinam: {
    key: "hatzi_hinam",
    label: "חצי חינם",
    url: "https://shop.hazi-hinam.co.il/",
    defaultDeliveryFee: 35.9,
    accentColor: "#7c3aed",
    badgeBg: "#f5f3ff",
    badgeText: "#6d28d9",
  },
};

export const STORE_INFO: Record<StoreKey, StoreInfo> = STORE_KEYS.reduce(
  (acc, key) => {
    const r = typedRatings.stores?.[key] ?? {};
    acc[key] = {
      ...BASE_STORE_META[key],
      label: r.label ?? BASE_STORE_META[key].label,
      goodsQuality: r.goods_quality ?? 7.0,
      serviceQuality: r.service_quality ?? 7.0,
      source: r.source ?? "הערכה ראשונית (ביקורות צרכנים)",
      notes: r.notes ?? "",
    };
    return acc;
  },
  {} as Record<StoreKey, StoreInfo>
);

export function getStoreInfo(key: StoreKey): StoreInfo {
  return STORE_INFO[key];
}

export function isValidStoreKey(value: string): value is StoreKey {
  return (STORE_KEYS as string[]).includes(value);
}
