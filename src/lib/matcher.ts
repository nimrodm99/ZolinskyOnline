import type { CatalogItem, MatchedItemOption } from "./types";

/**
 * Exact parity exclusion set from TitinskyOnline transparency_scanner.py.
 */
export const EXCLUDE_IF_UNREQUESTED = new Set<string>([
  "סטיק",
  "דאו",
  "דאב",
  "דאודורנט",
  "שמפו",
  "סבון",
  "קרם",
  "ג'ל",
  "רביולי",
  "ציפס",
  "צ'יפס",
  "חטיף",
]);

/**
 * Deterministic Hebrew grocery synonyms used ONLY in `fast` mode (zero AI).
 */
const HEBREW_SYNONYMS: Record<string, string[]> = {
  עגבניה: ["עגבניות", "עגבנייה"],
  עגבניות: ["עגבניה", "עגבנייה"],
  מלפפון: ["מלפפונים"],
  מלפפונים: ["מלפפון"],
  פלפל: ["פלפלים"],
  פלפלים: ["פלפל"],
  קלמנטינה: ["קלמנטינות"],
  קלמנטינות: ["קלמנטינה"],
  קוטג: ["קוטג'", "קוטג׳"],
  ליטר: ["ל", "ל'", "ליט"],
  "ל": ["ליטר"],
  גרם: ["ג", "גר", "ג'"],
  ג: ["גרם"],
  קג: ['ק"ג', "קילו"],
  חלב: ["חלב"],
  מוקפאת: ["מוקפא", "קפוא", "קפואה"],
  מוקפא: ["מוקפאת", "קפוא", "קפואה"],
  שרי: ["שרי"],
  סרדינים: ["סרדין"],
  סרדין: ["סרדינים"],
  יוגורט: ["יוגורטים"],
  אנגל: ["אנג'ל", "אנג׳ל"],
  "אנג'ל": ["אנגל"],
  תנובה: ["תנוב"],
  אסם: ["אוסם"],
  אוסם: ["אסם"],
  טרי: ["טרייה", "טריים"],
};

/**
 * Exact TypeScript port of transparency_scanner.py tokenize_hebrew().
 */
export function tokenizeHebrew(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\w\u0590-\u05FF.%]+/g, " ");
  return cleaned
    .split(/\s+/)
    .filter((tok) => tok.length > 1 || /^\d$/.test(tok));
}

function normalizeHebrewToken(token: string): string {
  // Strip Hebrew niqqud, geresh/gershayim variants
  return token
    .replace(/[\u0591-\u05C7]/g, "")
    .replace(/[״"]/g, "")
    .replace(/[׳']/g, "'")
    .toLowerCase()
    .trim();
}

function expandTokenVariants(token: string): string[] {
  const norm = normalizeHebrewToken(token);
  const plain = norm.replace(/'/g, "");
  const out = new Set<string>([norm, plain]);

  const syns = HEBREW_SYNONYMS[norm] ?? HEBREW_SYNONYMS[plain];
  if (syns) {
    for (const s of syns) out.add(normalizeHebrewToken(s));
  }

  // Light plural/prefix variants
  if (norm.length >= 4 && norm.endsWith("ים")) out.add(norm.slice(0, -2));
  if (norm.length >= 4 && norm.endsWith("ות")) out.add(norm.slice(0, -2));
  if (norm.length >= 4 && norm.startsWith("ה")) out.add(norm.slice(1));

  return [...out].filter(Boolean);
}

function toOption(
  entry: CatalogItem,
  qty: number,
  score: number,
  matchType: MatchedItemOption["matchType"]
): MatchedItemOption {
  const linePrice = Math.round(entry.price * qty * 100) / 100;
  return {
    code: entry.code,
    name: entry.name,
    manufacturer: entry.manufacturer,
    unitQty: entry.unitQty,
    unitMeasure: entry.unitMeasure,
    unitPrice: entry.price,
    linePrice,
    score: Math.round(score * 1000) / 1000,
    matchType,
  };
}

/**
 * Super-fast mode: exact parity with TitinskyOnline transparency_scanner.py match_item().
 */
export function matchItemSuperFast(
  catalog: CatalogItem[],
  query: string,
  qty = 1,
  barcode?: string | null
): MatchedItemOption | null {
  if (!catalog.length) return null;

  if (barcode) {
    const cleanBarcode = barcode.trim();
    const exact = catalog.find((entry) => entry.code === cleanBarcode);
    if (exact) {
      return toOption(exact, qty, 1.0, "barcode");
    }
  }

  const qTokens = new Set(tokenizeHebrew(query));
  if (qTokens.size === 0) return null;

  let bestEntry: CatalogItem | null = null;
  let bestScore = 0;

  for (const entry of catalog) {
    const nameText = entry.name || "";
    const haystack = `${nameText} ${entry.manufacturer || ""}`;
    const eTokens = new Set(tokenizeHebrew(haystack));

    // Check exclusions
    let excluded = false;
    for (const ex of EXCLUDE_IF_UNREQUESTED) {
      if (eTokens.has(ex) && !qTokens.has(ex)) {
        excluded = true;
        break;
      }
    }
    if (excluded) continue;

    let overlap = 0;
    for (const qt of qTokens) {
      if (eTokens.has(qt)) overlap++;
    }
    if (overlap === 0) continue;

    const nameTokens = new Set(tokenizeHebrew(nameText));
    let extraTokens = 0;
    for (const nt of nameTokens) {
      if (!qTokens.has(nt)) extraTokens++;
    }

    let score = overlap / (qTokens.size + 0.35 * extraTokens);
    if (qTokens.size <= 2 && (entry.unitMeasure || "").includes('ק"ג')) {
      score += 0.15;
    }

    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (!bestEntry || bestScore < 0.45) return null;
  return toOption(bestEntry, qty, bestScore, "token");
}

/**
 * Fast mode: enhanced deterministic Hebrew matcher (zero AI cost).
 * Normalizes Hebrew quotes/niqqud/synonyms, prioritizes barcodes, exact substring,
 * fat%/pack numbers, and returns top N alternatives so users can swap items live.
 */
export function matchItemFast(
  catalog: CatalogItem[],
  query: string,
  qty = 1,
  barcode?: string | null,
  topN = 3
): MatchedItemOption[] {
  if (!catalog.length) return [];

  const qNorm = normalizeHebrewToken(query);
  const rawTokens = tokenizeHebrew(query);
  const expandedGroups = rawTokens.map((t) => ({
    raw: normalizeHebrewToken(t),
    variants: expandTokenVariants(t),
  }));

  if (expandedGroups.length === 0 && !barcode) return [];

  const qBaseSet = new Set(rawTokens.map((t) => t.toLowerCase()));
  const cleanBarcode = barcode?.trim() || "";
  const scored: MatchedItemOption[] = [];

  for (const entry of catalog) {
    if (cleanBarcode && entry.code === cleanBarcode) {
      scored.push(toOption(entry, qty, 2.0, "barcode"));
      continue;
    }

    const nameText = entry.name || "";
    const haystack = `${nameText} ${entry.manufacturer || ""}`;
    const eRawTokens = tokenizeHebrew(haystack);
    const eNormTokens = new Set<string>();
    for (const t of eRawTokens) {
      eNormTokens.add(normalizeHebrewToken(t));
      eNormTokens.add(normalizeHebrewToken(t).replace(/'/g, ""));
    }

    // Apply safety exclusions unless explicitly requested
    let excluded = false;
    for (const ex of EXCLUDE_IF_UNREQUESTED) {
      if (eRawTokens.includes(ex) && !qBaseSet.has(ex)) {
        excluded = true;
        break;
      }
    }
    if (excluded) continue;

    let overlap = 0;
    let usedSynonym = false;
    for (const grp of expandedGroups) {
      if (eNormTokens.has(grp.raw) || eNormTokens.has(grp.raw.replace(/'/g, ""))) {
        overlap += 1.0;
      } else if (grp.variants.some((v) => eNormTokens.has(v))) {
        overlap += 0.92;
        usedSynonym = true;
      } else if (
        grp.raw.length >= 3 &&
        [...eNormTokens].some((et) => et.length >= 3 && (et.startsWith(grp.raw) || grp.raw.startsWith(et)))
      ) {
        overlap += 0.65;
        usedSynonym = true;
      }
    }

    if (overlap === 0) continue;

    const nameTokens = new Set(tokenizeHebrew(nameText).map((t) => normalizeHebrewToken(t)));
    let extraTokens = 0;
    for (const nt of nameTokens) {
      const covered = expandedGroups.some((grp) => grp.variants.includes(nt) || nt === grp.raw);
      if (!covered) extraTokens++;
    }

    let score = overlap / (expandedGroups.length + 0.3 * extraTokens);

    // Bonus for full normalized substring match
    const nameNorm = normalizeHebrewToken(nameText);
    const isExactSub = qNorm.length >= 3 && nameNorm.includes(qNorm);
    if (isExactSub) score += 0.2;

    // Bonus for produce sold by kg on short queries
    if (expandedGroups.length <= 2 && (entry.unitMeasure || "").includes('ק"ג')) {
      score += 0.15;
    }

    // Bonus for matching numbers (fat %, weights like 250/500/800/150)
    const numericTokens = rawTokens.filter((t) => /\d/.test(t));
    if (numericTokens.length > 0) {
      const matchedNums = numericTokens.filter((nt) =>
        nameNorm.includes(normalizeHebrewToken(nt))
      ).length;
      score += (matchedNums / numericTokens.length) * 0.12;
    }

    if (score >= 0.42) {
      scored.push(
        toOption(
          entry,
          qty,
          score,
          isExactSub ? "exact" : usedSynonym ? "synonym" : "token"
        )
      );
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.unitPrice - b.unitPrice;
  });

  // Deduplicate by item name + price for clean alternatives list
  const unique: MatchedItemOption[] = [];
  const seen = new Set<string>();
  for (const opt of scored) {
    const k = `${opt.name}|${opt.unitPrice}`;
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(opt);
    if (unique.length >= topN) break;
  }

  return unique;
}
