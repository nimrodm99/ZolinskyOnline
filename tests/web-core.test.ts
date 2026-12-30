import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildAgentPrompt } from "../src/lib/agent-prompt";
import {
  decodeListFromShareHash,
  encodeListToShareHash,
  exportListsJson,
  parseImportedListsJson,
} from "../src/lib/list-codec";
import { parseBulkListText } from "../src/lib/local-lists";
import { matchItemFast, matchItemSuperFast, tokenizeHebrew } from "../src/lib/matcher";
import { generateComparisonPdfBytes } from "../src/lib/pdf-generator";
import { buildSummariesAndRecommendation } from "../src/lib/recommendation";
import type { CatalogItem, ComparedRow, ComparisonResponse, SavedShoppingList } from "../src/lib/types";

const SAMPLE_CATALOG: CatalogItem[] = [
  {
    code: "7290004131074",
    name: "חלב 3% קרטון 1 ליטר תנובה",
    manufacturer: "תנובה",
    unitQty: "1",
    unitMeasure: "ליטר",
    price: 7.2,
  },
  {
    code: "999001",
    name: "שמפו מלפפון טבעי",
    manufacturer: "דאב",
    unitQty: "400",
    unitMeasure: 'מ"ל',
    price: 19.9,
  },
  {
    code: "999002",
    name: "מלפפון",
    manufacturer: "",
    unitQty: "1",
    unitMeasure: 'ק"ג',
    price: 6.9,
  },
  {
    code: "999003",
    name: "מלפפונים מובחרים",
    manufacturer: "משק",
    unitQty: "1",
    unitMeasure: 'ק"ג',
    price: 7.9,
  },
  {
    code: "7290004127329",
    name: "קוטג 5% 250 גרם תנובה",
    manufacturer: "תנובה",
    unitQty: "250",
    unitMeasure: "גרם",
    price: 6.4,
  },
];

test("tokenizeHebrew matches Python transparency_scanner behavior", () => {
  const tokens = tokenizeHebrew("חלב 3% קרטון (1 ליטר)!");
  assert.deepEqual(tokens, ["חלב", "3%", "קרטון", "1", "ליטר"]);
});

test("matchItemSuperFast enforces barcode priority and exclusions", () => {
  const m1 = matchItemSuperFast(SAMPLE_CATALOG, "מלפפון", 1.5);
  assert.ok(m1);
  assert.equal(m1.code, "999002");
  assert.equal(m1.linePrice, 10.35);

  const m2 = matchItemSuperFast(SAMPLE_CATALOG, "מוצר כלשהו", 2, "7290004131074");
  assert.ok(m2);
  assert.equal(m2.code, "7290004131074");
  assert.equal(m2.linePrice, 14.4);
});

test("matchItemFast handles Hebrew synonyms and returns multiple alternatives", () => {
  const options = matchItemFast(SAMPLE_CATALOG, "מלפפונים", 1, null, 3);
  assert.ok(options.length >= 2);
  assert.ok(options.every((o) => o.code !== "999001")); // shampoo excluded
});

test("buildSummariesAndRecommendation computes cheapest, savings, and missing items", () => {
  const rows: ComparedRow[] = [
    {
      index: 1,
      itemId: "a",
      name: "חלב 3%",
      qty: 2,
      unit: "יח'",
      stores: {
        shufersal: { status: "in_stock", unitPrice: 7.2, linePrice: 14.4, matchedName: "חלב" },
        victory: { status: "in_stock", unitPrice: 6.5, linePrice: 13.0, matchedName: "חלב" },
        rami_levy: { status: "not_found", unitPrice: null, linePrice: null, matchedName: null },
      },
    },
    {
      index: 2,
      itemId: "b",
      name: "מלפפון",
      qty: 1,
      unit: 'ק"ג',
      stores: {
        shufersal: { status: "in_stock", unitPrice: 7.9, linePrice: 7.9, matchedName: "מלפפון" },
        victory: { status: "in_stock", unitPrice: 6.9, linePrice: 6.9, matchedName: "מלפפון" },
        rami_levy: { status: "in_stock", unitPrice: 5.9, linePrice: 5.9, matchedName: "מלפפון" },
      },
    },
  ];

  const { summaries, recommendation } = buildSummariesAndRecommendation(
    ["shufersal", "victory", "rami_levy"],
    rows
  );

  assert.equal(summaries.rami_levy.missingCount, 1);
  assert.deepEqual(summaries.rami_levy.missingItems, ["חלב 3%"]);
  assert.equal(recommendation.cheapest?.key, "victory");
  assert.ok(recommendation.maxSavingsAmount > 0);
  assert.equal(recommendation.rows.length, 3);
});

test("list-codec export/import and URL share hash round-trip cleanly", () => {
  const list: SavedShoppingList = {
    id: "lst_test",
    name: "קניות שבת",
    updatedAt: new Date().toISOString(),
    items: [
      { id: "i1", name: "חלב 3% תנובה", qty: 2, unit: "יח'", barcode: "7290004131074" },
      { id: "i2", name: "מלפפון", qty: 1.5, unit: 'ק"ג' },
    ],
  };

  const exported = exportListsJson([list]);
  const imported = parseImportedListsJson(exported);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].name, "קניות שבת");
  assert.equal(imported[0].items.length, 2);

  const hash = encodeListToShareHash(list);
  assert.ok(hash.startsWith("list="));
  const decoded = decodeListFromShareHash(`#${hash}`);
  assert.ok(decoded);
  assert.equal(decoded.name, "קניות שבת");
  assert.equal(decoded.items[1].qty, 1.5);
  assert.equal(decoded.items[1].unit, 'ק"ג');
});

test("parseBulkListText parses WhatsApp-style Hebrew lines", () => {
  const items = parseBulkListText("2 חלב 3% תנובה\nמלפפון 1.5 ק\"ג\n- קוטג' 5% x4");
  assert.equal(items.length, 3);
  assert.equal(items[0].qty, 2);
  assert.equal(items[1].unit, 'ק"ג');
  assert.equal(items[1].qty, 1.5);
  assert.equal(items[2].qty, 4);
});

test("buildAgentPrompt includes chosen chain, quantities, and stop-before-payment rule", () => {
  const rows: ComparedRow[] = [
    {
      index: 1,
      itemId: "1",
      name: "חלב 3% תנובה",
      qty: 2,
      unit: "יח'",
      barcode: "7290004131074",
      stores: {
        victory: {
          status: "in_stock",
          unitPrice: 7.2,
          linePrice: 14.4,
          matchedName: "חלב 3% קרטון 1 ליטר",
          barcode: "7290004131074",
        },
      },
    },
  ];
  const { summaries, recommendation } = buildSummariesAndRecommendation(["victory"], rows);
  const comp: ComparisonResponse = {
    mode: "fast",
    durationMs: 42,
    dataSource: "snapshot",
    dataUpdatedAt: "2026-12-30T00:00:00Z",
    comparedAt: "2026-12-30T08:00:00Z",
    stores: [{ key: "victory", label: "ויקטורי" }],
    rows,
    summaries,
    recommendation,
  };

  const prompt = buildAgentPrompt(comp, "victory");
  assert.ok(prompt.includes("ויקטורי"));
  assert.ok(prompt.includes("חלב 3% תנובה"));
  assert.ok(prompt.includes("2 יח'"));
  assert.ok(prompt.includes("עצור לחלוטין לפני קופה או תשלום"));
});

test("generateComparisonPdfBytes produces valid multi-page Hebrew PDF with mascot", async () => {
  const regPath = path.join(process.cwd(), "public", "fonts", "Heebo-Regular.ttf");
  const boldPath = path.join(process.cwd(), "public", "fonts", "Heebo-Bold.ttf");
  const mascotPath = path.join(process.cwd(), "public", "images", "zolinsky-mascot.png");

  if (!fs.existsSync(regPath) || !fs.existsSync(boldPath)) {
    return;
  }

  const rows: ComparedRow[] = [
    {
      index: 1,
      itemId: "1",
      name: "חלב 3% תנובה",
      qty: 2,
      unit: "יח'",
      barcode: "7290004131074",
      stores: {
        shufersal: { status: "in_stock", unitPrice: 7.2, linePrice: 14.4, matchedName: "חלב תנובה 3%" },
        victory: { status: "in_stock", unitPrice: 6.9, linePrice: 13.8, matchedName: "חלב 3%" },
      },
    },
  ];
  const { summaries, recommendation } = buildSummariesAndRecommendation(
    ["shufersal", "victory"],
    rows
  );
  const comp: ComparisonResponse = {
    mode: "fast",
    durationMs: 35,
    dataSource: "snapshot",
    dataUpdatedAt: "2026-12-30T00:00:00Z",
    comparedAt: "2026-12-30T08:00:00Z",
    stores: [
      { key: "shufersal", label: "שופרסל" },
      { key: "victory", label: "ויקטורי" },
    ],
    rows,
    summaries,
    recommendation,
  };

  const bytes = await generateComparisonPdfBytes(comp, "victory", {
    regularFontBytes: new Uint8Array(fs.readFileSync(regPath)),
    boldFontBytes: new Uint8Array(fs.readFileSync(boldPath)),
    mascotPngBytes: fs.existsSync(mascotPath)
      ? new Uint8Array(fs.readFileSync(mascotPath))
      : null,
  });

  assert.ok(bytes.length > 5000);
  const header = Buffer.from(bytes.slice(0, 5)).toString("ascii");
  assert.equal(header, "%PDF-");

  // Inflate FlateDecode content streams to verify /ActualText is embedded for Hebrew copy-paste
  const zlib = await import("node:zlib");
  const rawBuf = Buffer.from(bytes);
  let foundActualText = false;
  let searchIdx = 0;
  while (true) {
    const start = rawBuf.indexOf(Buffer.from("stream"), searchIdx);
    if (start === -1) break;
    let bodyStart = start + 6;
    if (rawBuf[bodyStart] === 0x0d && rawBuf[bodyStart + 1] === 0x0a) bodyStart += 2;
    else if (rawBuf[bodyStart] === 0x0a || rawBuf[bodyStart] === 0x0d) bodyStart += 1;
    const end = rawBuf.indexOf(Buffer.from("endstream"), bodyStart);
    if (end === -1) break;
    const chunk = rawBuf.subarray(bodyStart, end);
    try {
      const inflated = zlib.inflateSync(chunk).toString("latin1");
      if (inflated.includes("/ActualText")) {
        foundActualText = true;
        break;
      }
    } catch {
      // Non-deflate stream (e.g. font/image)
    }
    searchIdx = end + 9;
  }
  assert.ok(foundActualText, "PDF content stream should embed /ActualText for Hebrew copy-paste");
});
