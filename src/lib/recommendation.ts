import { RATING_WEIGHTS, getStoreInfo } from "./stores";
import type {
  ComparedRow,
  ComparisonResponse,
  RecommendationRow,
  StoreKey,
  StoreSummary,
} from "./types";

/**
 * Compute per-chain summaries and weighted recommendation with exact numeric parity
 * to generate_comparison_pdf.py's compute_recommendation().
 */
export function buildSummariesAndRecommendation(
  storeKeys: StoreKey[],
  rows: ComparedRow[]
): {
  summaries: Record<StoreKey, StoreSummary>;
  recommendation: ComparisonResponse["recommendation"];
} {
  const totalItems = rows.length;
  const summaries = {} as Record<StoreKey, StoreSummary>;
  const foundCounts: Record<string, number> = {};
  const prices: Record<string, number> = {};
  const eligiblePrices: Record<string, number> = {};

  for (const key of storeKeys) {
    const info = getStoreInfo(key);
    let subtotal = 0;
    let found = 0;
    const missingItems: string[] = [];

    for (const row of rows) {
      const cell = row.stores[key];
      if (cell && cell.status === "in_stock" && typeof cell.linePrice === "number") {
        subtotal += cell.linePrice;
        found++;
      } else {
        missingItems.push(row.name);
      }
    }

    subtotal = Math.round(subtotal * 100) / 100;
    const deliveryFee = found > 0 ? info.defaultDeliveryFee : 0;
    const totalPayable = found > 0 ? Math.round((subtotal + deliveryFee) * 100) / 100 : 0;

    summaries[key] = {
      storeKey: key,
      label: info.label,
      foundCount: found,
      totalItems,
      missingCount: missingItems.length,
      missingItems,
      subtotal,
      deliveryFee,
      totalPayable,
    };

    foundCounts[key] = found;
    if (totalPayable > 0) {
      prices[key] = totalPayable;
      if (totalItems === 0 || found >= 0.75 * totalItems) {
        eligiblePrices[key] = totalPayable;
      }
    }
  }

  const eligibleVals = Object.values(eligiblePrices);
  const allVals = Object.values(prices);
  const minPrice =
    eligibleVals.length > 0
      ? Math.min(...eligibleVals)
      : allVals.length > 0
      ? Math.min(...allVals)
      : null;

  const comparableVals = eligibleVals.length > 0 ? eligibleVals : allVals;
  const maxPrice = comparableVals.length > 0 ? Math.max(...comparableVals) : null;
  const avgPrice =
    comparableVals.length > 0
      ? comparableVals.reduce((a, b) => a + b, 0) / comparableVals.length
      : null;

  const wPrice = RATING_WEIGHTS.price;
  const wGoods = RATING_WEIGHTS.goodsQuality;
  const wService = RATING_WEIGHTS.serviceQuality;
  const penaltyPerItem = RATING_WEIGHTS.missingPenaltyPerItem;

  const recRows: RecommendationRow[] = storeKeys.map((key) => {
    const info = getStoreInfo(key);
    const sum = summaries[key];
    const found = sum.foundCount;
    const missing = sum.missingCount;
    const completeness = totalItems > 0 ? found / totalItems : 1;
    const priceVal = prices[key] ?? null;

    let priceScore = 0;
    if (priceVal !== null && minPrice !== null) {
      if (totalItems > 0 && found < 0.75 * totalItems) {
        priceScore = Math.min(10, 10 * (minPrice / priceVal)) * completeness * completeness;
      } else {
        priceScore = Math.min(10, 10 * (minPrice / priceVal));
      }
    }

    const rawScore = wPrice * priceScore + wGoods * info.goodsQuality + wService * info.serviceQuality;
    const penalty = missing * penaltyPerItem;
    const totalScore = Math.max(0, rawScore - penalty);

    return {
      rank: 0,
      key,
      label: info.label,
      found,
      totalItems,
      missing,
      missingItems: sum.missingItems,
      penalty: Math.round(penalty * 100) / 100,
      subtotal: sum.subtotal,
      deliveryFee: sum.deliveryFee,
      price: priceVal,
      priceScore: Math.round(priceScore * 100) / 100,
      goodsQuality: info.goodsQuality,
      serviceQuality: info.serviceQuality,
      source: info.source,
      totalScore: Math.round(totalScore * 100) / 100,
      isCheapest: false,
      isRecommended: false,
      savingsVsMax:
        priceVal !== null && maxPrice !== null ? Math.round((maxPrice - priceVal) * 100) / 100 : 0,
      savingsVsAvg:
        priceVal !== null && avgPrice !== null ? Math.round((avgPrice - priceVal) * 100) / 100 : 0,
    };
  });

  // Sort by totalScore descending
  recRows.sort((a, b) => b.totalScore - a.totalScore);
  recRows.forEach((row, idx) => {
    row.rank = idx + 1;
    row.isRecommended = idx === 0 && row.found > 0;
  });

  // Find cheapest chain (prefer eligible chains with >=75% items)
  const cheapestCandidates = recRows.filter((r) =>
    r.price !== null && (eligibleVals.length === 0 || (totalItems === 0 || r.found >= 0.75 * totalItems))
  );
  cheapestCandidates.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  const cheapest = cheapestCandidates[0] ?? null;
  if (cheapest) {
    cheapest.isCheapest = true;
  }

  // Find most expensive comparable chain for savings calculation
  const mostExpCandidates = recRows.filter((r) =>
    r.price !== null && (eligibleVals.length === 0 || (totalItems === 0 || r.found >= 0.75 * totalItems))
  );
  mostExpCandidates.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
  const mostExpensive = mostExpCandidates[0] ?? null;

  const maxSavingsAmount =
    cheapest?.price != null && mostExpensive?.price != null
      ? Math.round((mostExpensive.price - cheapest.price) * 100) / 100
      : 0;
  const maxSavingsPercent =
    mostExpensive?.price && mostExpensive.price > 0
      ? Math.round((maxSavingsAmount / mostExpensive.price) * 1000) / 10
      : 0;

  return {
    summaries,
    recommendation: {
      weights: {
        price: wPrice,
        goods: wGoods,
        service: wService,
        penalty: penaltyPerItem,
      },
      rows: recRows,
      winner: recRows[0]?.found ? recRows[0] : null,
      cheapest,
      maxSavingsAmount,
      maxSavingsPercent,
      mostExpensiveLabel: mostExpensive?.label ?? null,
      mostExpensivePrice: mostExpensive?.price ?? null,
    },
  };
}

/**
 * Recompute totals locally after the user swaps an alternative item in `fast` mode.
 */
export function recomputeComparisonWithSelection(
  current: ComparisonResponse,
  rowIndex: number,
  storeKey: StoreKey,
  selectedCode: string
): ComparisonResponse {
  const nextRows = current.rows.map((row) => {
    if (row.index !== rowIndex) return row;
    const cell = row.stores[storeKey];
    if (!cell?.alternatives?.length) return row;
    const alt = cell.alternatives.find((a) => a.code === selectedCode);
    if (!alt) return row;

    return {
      ...row,
      stores: {
        ...row.stores,
        [storeKey]: {
          ...cell,
          status: "in_stock" as const,
          unitPrice: alt.unitPrice,
          linePrice: alt.linePrice,
          matchedName: alt.name,
          manufacturer: alt.manufacturer,
          unitMeasure: alt.unitMeasure,
          barcode: alt.code,
          score: alt.score,
          matchType: alt.matchType,
          selectedCode: alt.code,
        },
      },
    };
  });

  const storeKeys = current.stores.map((s) => s.key);
  const { summaries, recommendation } = buildSummariesAndRecommendation(storeKeys, nextRows);
  return {
    ...current,
    rows: nextRows,
    summaries,
    recommendation,
  };
}
