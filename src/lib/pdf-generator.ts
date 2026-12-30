import fontkit from "@pdf-lib/fontkit";
import bidiFactory from "bidi-js";
import {
  PDFArray,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFPage,
  type PDFFont,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  PDFOperator,
  PDFOperatorNames,
} from "pdf-lib";
import { buildAgentPrompt } from "./agent-prompt";
import { getStoreInfo } from "./stores";
import type { ComparisonResponse, StoreKey } from "./types";

const bidi = bidiFactory();

export interface PdfAssets {
  regularFontBytes: Uint8Array;
  boldFontBytes: Uint8Array;
  mascotPngBytes?: Uint8Array | null;
}

const TEAL = rgb(0.059, 0.463, 0.431); // #0f766e
const TEAL_LIGHT = rgb(0.925, 0.992, 0.961); // #ecfdf5
const TEAL_BORDER = rgb(0.6, 0.965, 0.894);
const AMBER = rgb(0.961, 0.62, 0.043); // #f59e0b
const AMBER_LIGHT = rgb(1.0, 0.984, 0.922); // #fffbeb
const SLATE_900 = rgb(0.059, 0.09, 0.165);
const SLATE_700 = rgb(0.2, 0.255, 0.333);
const SLATE_500 = rgb(0.392, 0.455, 0.545);
const SLATE_200 = rgb(0.886, 0.91, 0.941);
const SLATE_50 = rgb(0.973, 0.98, 0.988);
const RED_700 = rgb(0.725, 0.11, 0.11);
const RED_50 = rgb(0.996, 0.949, 0.949);
const WHITE = rgb(1, 1, 1);

/** Convert logical UTF-16 string to UTF-16BE hex string with BOM for PDF /ActualText. */
function toUtf16BeHex(str: string): string {
  let hex = "FEFF";
  for (let i = 0; i < str.length; i++) {
    hex += str.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0");
  }
  return hex;
}

/** Reorder a single logical RTL line into visual glyph order using Unicode BiDi Algorithm. */
function toVisualRtl(logicalText: string): string {
  if (!logicalText) return "";
  try {
    const levels = bidi.getEmbeddingLevels(logicalText, "rtl");
    const mirrored = bidi.getMirroredCharactersMap(logicalText, levels.levels);
    const chars = Array.from(logicalText).map((ch, idx) => mirrored.get(idx) ?? ch);
    const indices = bidi.getReorderedIndices(logicalText, levels);
    return indices.map((i) => chars[i]).join("");
  } catch {
    return logicalText;
  }
}

/**
 * Split a visually ordered BiDi string into pure-Hebrew vs non-Hebrew runs so
 * @pdf-lib/fontkit's internal RTL heuristic cannot double-reverse mixed lines.
 */
function buildVisualRuns(
  logicalText: string,
  font: PDFFont,
  fontSize: number
): { runs: { input: string; width: number }[]; totalWidth: number } {
  const visual = toVisualRtl(logicalText);
  const parts = visual.match(/[\u0590-\u05FF]+|[^\u0590-\u05FF]+/g) ?? [];
  const runs: { input: string; width: number }[] = [];
  let totalWidth = 0;

  for (const part of parts) {
    const isHebrew = /^[\u0590-\u05FF]+$/.test(part);
    const input = isHebrew ? Array.from(part).reverse().join("") : part;
    let width = 0;
    try {
      width = font.widthOfTextAtSize(input, fontSize);
    } catch {
      width = input.length * fontSize * 0.52;
    }
    runs.push({ input, width });
    totalWidth += width;
  }

  return { runs, totalWidth };
}

/** Replace unsupported control chars / emojis cleanly for embedded Heebo TTF. */
function sanitizeText(text: string): string {
  return text
    .replace(/[\u200f\u200e\u2066-\u2069]/g, "")
    .replace(/[״"]/g, '"')
    .replace(/[׳']/g, "'")
    .replace(/—|–/g, "-")
    .replace(/•/g, "·")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\*\*/g, "");
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const clean = sanitizeText(text);
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      let width = 0;
      try {
        width = buildVisualRuns(candidate, font, fontSize).totalWidth;
      } catch {
        width = candidate.length * fontSize * 0.55;
      }
      if (width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Draw RTL text right-aligned (or centered) using bidi-js visual ordering.
 * We also remove the trailing slash inside the prompt URL? No — URL is fixed in agent-prompt.ts
 * by stripping trailing slash inside parentheses if needed, and we avoid /ActualText per-run mismatch.
 */
function drawRtlText(
  page: PDFPage,
  logicalText: string,
  options: {
    xRight: number;
    y: number;
    font: PDFFont;
    size: number;
    color?: ReturnType<typeof rgb>;
    align?: "right" | "center";
    boxWidth?: number;
  }
): void {
  const clean = sanitizeText(logicalText);
  if (!clean) return;
  const { font, size, color = SLATE_900, align = "right", boxWidth = 0 } = options;

  let runs: { input: string; width: number }[];
  let totalWidth: number;
  try {
    const built = buildVisualRuns(clean, font, size);
    runs = built.runs;
    totalWidth = built.totalWidth;
  } catch {
    return;
  }

  let cursorX =
    align === "center"
      ? options.xRight - boxWidth / 2 - totalWidth / 2
      : options.xRight - totalWidth;

  // Wrap in /Span << /ActualText <FEFF...> >> BDC ... EMC for accurate clipboard copy
  const dict = page.doc.context.obj({
    ActualText: PDFHexString.of(toUtf16BeHex(clean)),
  });
  page.pushOperators(
    pushGraphicsState(),
    PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [
      PDFName.of("Span"),
      dict as unknown as PDFArray,
    ])
  );
  for (const run of runs) {
    page.drawText(run.input, { x: cursorX, y: options.y, size, font, color });
    cursorX += run.width;
  }
  page.pushOperators(
    PDFOperator.of(PDFOperatorNames.EndMarkedContent),
    popGraphicsState()
  );
}

/** Add a footer with brand + page number on every page. */
function stampFooters(pdfDoc: PDFDocument, regularFont: PDFFont, dateStr: string): void {
  const pages = pdfDoc.getPages();
  const total = pages.length;
  pages.forEach((page, idx) => {
    const { width } = page.getSize();
    page.drawLine({
      start: { x: 34, y: 30 },
      end: { x: width - 34, y: 30 },
      thickness: 0.6,
      color: SLATE_200,
    });
    drawRtlText(
      page,
      `זולינסקי - השוואת סלי קניות | ${dateStr} | הנתונים מהרשימה שלך נשמרים על המכשיר בלבד`,
      { xRight: width - 34, y: 17, font: regularFont, size: 7.5, color: SLATE_500 }
    );
    page.drawText(`${idx + 1} / ${total}`, {
      x: 34,
      y: 17,
      size: 7.5,
      font: regularFont,
      color: SLATE_500,
    });
  });
}

async function fetchDefaultAssets(): Promise<PdfAssets> {
  const [regRes, boldRes, mascotRes] = await Promise.all([
    fetch("/fonts/Heebo-Regular.ttf"),
    fetch("/fonts/Heebo-Bold.ttf"),
    fetch("/images/zolinsky-mascot.png").catch(() => null),
  ]);
  if (!regRes.ok || !boldRes.ok) {
    throw new Error("Failed to load Hebrew fonts for PDF generation.");
  }
  return {
    regularFontBytes: new Uint8Array(await regRes.arrayBuffer()),
    boldFontBytes: new Uint8Array(await boldRes.arrayBuffer()),
    mascotPngBytes:
      mascotRes && mascotRes.ok ? new Uint8Array(await mascotRes.arrayBuffer()) : null,
  };
}

/**
 * Generates a full multi-page Hebrew RTL Zolinsky comparison PDF containing:
 * 1. Header with mascot logo, mode, runtime & date
 * 2. Cheapest / Recommended chain summary & weighted ranking table
 * 3. Per-chain cost breakdown & missing items
 * 4. Full itemized comparison table
 * 5. Dedicated boxed AI Agent Prompt page/section for the selected chain
 */
export async function generateComparisonPdfBytes(
  result: ComparisonResponse,
  targetStoreKey?: StoreKey,
  providedAssets?: PdfAssets
): Promise<Uint8Array> {
  const assets = providedAssets ?? (await fetchDefaultAssets());
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const regularFont = await pdfDoc.embedFont(assets.regularFontBytes, { subset: false });
  const boldFont = await pdfDoc.embedFont(assets.boldFontBytes, { subset: false });

  let mascotImage = null;
  if (assets.mascotPngBytes) {
    try {
      mascotImage = await pdfDoc.embedPng(assets.mascotPngBytes);
    } catch {
      mascotImage = null;
    }
  }

  const chosenKey: StoreKey =
    targetStoreKey ??
    result.recommendation.cheapest?.key ??
    result.recommendation.winner?.key ??
    result.stores[0]?.key ??
    "shufersal";
  const chosenStore = getStoreInfo(chosenKey);
  const dateDisplay = new Date(result.comparedAt || Date.now()).toLocaleDateString("he-IL");
  const modeLabel = result.mode === "super_fast" ? "סופר-מהיר (טורבו)" : "מהיר (מורחב + חלופות)";

  // Use A4 landscape when comparing >= 4 chains for readable columns
  const isWide = result.stores.length >= 4;
  const pageWidth = isWide ? 841.89 : 595.28;
  const pageHeight = isWide ? 595.28 : 841.89;
  const marginX = 34;
  const contentWidth = pageWidth - marginX * 2;
  const xRight = pageWidth - marginX;
  const bottomLimit = 46;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 36;

  const ensureSpace = (needed: number) => {
    if (y - needed < bottomLimit) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 38;
      return true;
    }
    return false;
  };

  // === PAGE 1 HEADER ===
  page.drawRectangle({
    x: marginX,
    y: y - 58,
    width: contentWidth,
    height: 62,
    color: TEAL_LIGHT,
    borderColor: TEAL,
    borderWidth: 1.5,
  });

  if (mascotImage) {
    const imgDim = 50;
    page.drawImage(mascotImage, {
      x: xRight - imgDim - 8,
      y: y - 52,
      width: imgDim,
      height: imgDim,
    });
  }

  const titleXRight = mascotImage ? xRight - 66 : xRight - 14;
  drawRtlText(page, "זולינסקי - דוח השוואת סל קניות", {
    xRight: titleXRight,
    y: y - 22,
    font: boldFont,
    size: 18,
    color: TEAL,
  });
  drawRtlText(
    page,
    `מצב השוואה: ${modeLabel} | תאריך: ${dateDisplay} | זמן חישוב: ${(result.durationMs / 1000).toFixed(2)} שניות | מקור: ${result.dataSource === "supabase" ? "Supabase" : "תמונת מצב שקיפות חוק המזון"}`,
    { xRight: titleXRight, y: y - 42, font: regularFont, size: 8.5, color: SLATE_700 }
  );

  y -= 76;

  // === 1. WINNER & CHEAPEST HIGHLIGHT ===
  const rec = result.recommendation;
  const cheapest = rec.cheapest;
  const winner = rec.winner;

  drawRtlText(page, "1. סיכום והמלצה", { xRight, y, font: boldFont, size: 12.5, color: TEAL });
  y -= 10;

  page.drawRectangle({
    x: marginX,
    y: y - 52,
    width: contentWidth,
    height: 52,
    color: AMBER_LIGHT,
    borderColor: AMBER,
    borderWidth: 1.2,
  });

  const headlineText = cheapest
    ? `הרשת הזולה ביותר: ${cheapest.label} (${cheapest.price?.toFixed(2) ?? "-"} ₪ כולל משלוח משוער)` +
      (rec.maxSavingsAmount > 0
        ? ` - חיסכון של עד ${rec.maxSavingsAmount.toFixed(2)} ₪ (${rec.maxSavingsPercent}%) לעומת ${rec.mostExpensiveLabel}`
        : "")
    : "לא נמצאו נתונים מספקים לחישוב הרשת הזולה ביותר";

  drawRtlText(page, headlineText, {
    xRight: xRight - 12,
    y: y - 20,
    font: boldFont,
    size: 10.5,
    color: SLATE_900,
  });

  const subText = winner
    ? `המלצת זולינסקי המשוקללת: ${winner.label} (ציון ${winner.totalScore.toFixed(2)}/10 | מחיר ${Math.round(rec.weights.price * 100)}%, איכות סחורה ${Math.round(rec.weights.goods * 100)}%, שירות ${Math.round(rec.weights.service * 100)}%, קנס ${rec.weights.penalty.toFixed(2)} לחוסר)`
    : "";
  drawRtlText(page, subText, {
    xRight: xRight - 12,
    y: y - 38,
    font: regularFont,
    size: 8.5,
    color: SLATE_700,
  });

  y -= 68;

  // === RANKING TABLE ===
  const rankCols = [
    { label: "דירוג", w: 0.06 },
    { label: "רשת", w: 0.16 },
    { label: "נמצאו", w: 0.1 },
    { label: "מוצרים", w: 0.12 },
    { label: "משלוח משוער", w: 0.12 },
    { label: "סה\"כ לתשלום", w: 0.14 },
    { label: "איכות / שירות", w: 0.13 },
    { label: "ציון / חיסכון", w: 0.17 },
  ];

  const drawTableHeader = (cols: { label: string; w: number }[], rowH = 22) => {
    page.drawRectangle({
      x: marginX,
      y: y - rowH,
      width: contentWidth,
      height: rowH,
      color: TEAL,
    });
    let cursorRight = xRight;
    for (const col of cols) {
      const colW = contentWidth * col.w;
      drawRtlText(page, col.label, {
        xRight: cursorRight - 5,
        y: y - 14.5,
        font: boldFont,
        size: 8,
        color: WHITE,
      });
      cursorRight -= colW;
    }
    y -= rowH;
  };

  drawTableHeader(rankCols);
  rec.rows.forEach((row, idx) => {
    ensureSpace(22);
    const rowH = 21;
    page.drawRectangle({
      x: marginX,
      y: y - rowH,
      width: contentWidth,
      height: rowH,
      color: row.isCheapest ? TEAL_LIGHT : idx % 2 === 1 ? SLATE_50 : WHITE,
      borderColor: SLATE_200,
      borderWidth: 0.5,
    });

    const cells = [
      String(row.rank),
      `${row.label}${row.isCheapest ? " (זולה)" : ""}`,
      `${row.found}/${row.totalItems}`,
      `${row.subtotal.toFixed(2)} ₪`,
      `${row.deliveryFee.toFixed(2)} ₪`,
      row.price !== null ? `${row.price.toFixed(2)} ₪` : "לא זמין",
      `${row.goodsQuality.toFixed(1)} / ${row.serviceQuality.toFixed(1)}`,
      `${row.totalScore.toFixed(2)} | חיסכון ${row.savingsVsMax.toFixed(0)} ₪`,
    ];

    let cursorRight = xRight;
    rankCols.forEach((col, cIdx) => {
      const colW = contentWidth * col.w;
      drawRtlText(page, cells[cIdx], {
        xRight: cursorRight - 5,
        y: y - 13.5,
        font: cIdx === 1 || cIdx === 5 ? boldFont : regularFont,
        size: 7.8,
        color: cIdx === 2 && row.missing > 0 ? RED_700 : SLATE_900,
      });
      cursorRight -= colW;
    });
    y -= rowH;
  });

  // === MISSING ITEMS SUMMARY ===
  const chainsWithMissing = rec.rows.filter((r) => r.missingItems.length > 0);
  if (chainsWithMissing.length > 0) {
    y -= 14;
    ensureSpace(40);
    drawRtlText(page, "פריטים חסרים לפי רשת:", { xRight, y, font: boldFont, size: 9.5, color: RED_700 });
    y -= 14;
    for (const row of chainsWithMissing) {
      const text = `${row.label} (${row.missing}): ${row.missingItems.join(", ")}`;
      const wrapped = wrapText(text, regularFont, 7.6, contentWidth - 16);
      ensureSpace(wrapped.length * 11 + 8);
      page.drawRectangle({
        x: marginX,
        y: y - wrapped.length * 11 - 4,
        width: contentWidth,
        height: wrapped.length * 11 + 6,
        color: RED_50,
        borderColor: SLATE_200,
        borderWidth: 0.4,
      });
      wrapped.forEach((line, lIdx) => {
        drawRtlText(page, line, {
          xRight: xRight - 8,
          y: y - 9 - lIdx * 11,
          font: regularFont,
          size: 7.6,
          color: RED_700,
        });
      });
      y -= wrapped.length * 11 + 8;
    }
  }

  // === 2. ITEMIZED COMPARISON TABLE ===
  y -= 16;
  ensureSpace(60);
  drawRtlText(page, `2. השוואת מוצרים מפורטת (${result.rows.length} פריטים)`, {
    xRight,
    y,
    font: boldFont,
    size: 12,
    color: TEAL,
  });
  y -= 10;

  const storeCount = Math.max(1, result.stores.length);
  const idxW = 0.045;
  const nameW = isWide ? 0.235 : 0.3;
  const qtyW = 0.08;
  const eachStoreW = (1 - idxW - nameW - qtyW) / storeCount;

  const itemCols = [
    { label: "#", w: idxW },
    { label: "מוצר", w: nameW },
    { label: "כמות", w: qtyW },
    ...result.stores.map((s) => ({ label: s.label, w: eachStoreW })),
  ];

  drawTableHeader(itemCols, 22);

  result.rows.forEach((row, rIdx) => {
    const rowH = 26;
    if (ensureSpace(rowH + 4)) {
      drawTableHeader(itemCols, 22);
    }

    page.drawRectangle({
      x: marginX,
      y: y - rowH,
      width: contentWidth,
      height: rowH,
      color: rIdx % 2 === 1 ? SLATE_50 : WHITE,
      borderColor: SLATE_200,
      borderWidth: 0.4,
    });

    let cursorRight = xRight;
    // #
    drawRtlText(page, String(row.index), {
      xRight: cursorRight - 4,
      y: y - 14,
      font: regularFont,
      size: 7.4,
      color: SLATE_500,
    });
    cursorRight -= contentWidth * idxW;

    // Product name
    const shortName = row.name.length > 34 ? `${row.name.slice(0, 32)}..` : row.name;
    drawRtlText(page, shortName, {
      xRight: cursorRight - 4,
      y: y - 12,
      font: boldFont,
      size: 7.4,
      color: SLATE_900,
    });
    if (row.barcode) {
      drawRtlText(page, row.barcode, {
        xRight: cursorRight - 4,
        y: y - 21,
        font: regularFont,
        size: 6.2,
        color: SLATE_500,
      });
    }
    cursorRight -= contentWidth * nameW;

    // Qty
    drawRtlText(page, `${row.qty} ${row.unit}`, {
      xRight: cursorRight - 4,
      y: y - 14,
      font: regularFont,
      size: 7.2,
      color: SLATE_700,
    });
    cursorRight -= contentWidth * qtyW;

    // Store cells
    for (const s of result.stores) {
      const cell = row.stores[s.key];
      const colW = contentWidth * eachStoreW;
      if (cell && cell.status === "in_stock" && cell.linePrice !== null) {
        drawRtlText(page, `${cell.linePrice.toFixed(2)} ₪`, {
          xRight: cursorRight - 4,
          y: y - 11.5,
          font: boldFont,
          size: 7.4,
          color: SLATE_900,
        });
        const matchSub = cell.matchedName
          ? cell.matchedName.length > 18
            ? `${cell.matchedName.slice(0, 16)}..`
            : cell.matchedName
          : "";
        if (matchSub) {
          drawRtlText(page, matchSub, {
            xRight: cursorRight - 4,
            y: y - 21,
            font: regularFont,
            size: 5.9,
            color: SLATE_500,
          });
        }
      } else {
        drawRtlText(page, "חסר", {
          xRight: cursorRight - 4,
          y: y - 14.5,
          font: boldFont,
          size: 7.2,
          color: RED_700,
        });
      }
      cursorRight -= colW;
    }
    y -= rowH;
  });

  // === 3. DEDICATED AI AGENT PROMPT PAGE ===
  page = pdfDoc.addPage([pageWidth, pageHeight]);
  y = pageHeight - 38;

  drawRtlText(page, `3. פרומפט מוכן להעתקה לסוכן ה-AI שלך (${chosenStore.label})`, {
    xRight,
    y,
    font: boldFont,
    size: 13.5,
    color: TEAL,
  });
  y -= 16;
  drawRtlText(
    page,
    "העתיקו את כל הטקסט בתוך המסגרת ושלחו לסוכן ה-AI שלכם (כולל הוראה מפורשת לעצור לפני התשלום לאישורכם):",
    { xRight, y, font: regularFont, size: 8.5, color: SLATE_700 }
  );
  y -= 14;

  const promptText = buildAgentPrompt(result, chosenKey);
  const promptLines = wrapText(promptText, regularFont, 8.8, contentWidth - 28);
  const lineHeight = 13.2;

  let lineCursor = 0;
  while (lineCursor < promptLines.length) {
    const availH = y - bottomLimit - 18;
    const maxLinesHere = Math.max(1, Math.floor(availH / lineHeight));
    const slice = promptLines.slice(lineCursor, lineCursor + maxLinesHere);
    const boxH = slice.length * lineHeight + 20;

    page.drawRectangle({
      x: marginX,
      y: y - boxH,
      width: contentWidth,
      height: boxH,
      color: SLATE_50,
      borderColor: TEAL_BORDER,
      borderWidth: 1.5,
    });

    slice.forEach((line, idx) => {
      if (!line) return;
      const isHeading =
        line.startsWith("אנא מלא") ||
        line.startsWith("רשימת המוצרים") ||
        line.startsWith("כללי ביצוע") ||
        line.startsWith("5.");
      drawRtlText(page, line, {
        xRight: xRight - 14,
        y: y - 16 - idx * lineHeight,
        font: isHeading ? boldFont : regularFont,
        size: 8.6,
        color: line.startsWith("5.") ? RED_700 : SLATE_900,
      });
    });

    lineCursor += slice.length;
    if (lineCursor < promptLines.length) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 38;
    } else {
      y -= boxH + 12;
    }
  }

  // Mark document language & ensure valid trailer metadata
  pdfDoc.setTitle(`זולינסקי - השוואת סל קניות (${chosenStore.label})`);
  pdfDoc.setAuthor("Zolinsky / זולינסקי");
  pdfDoc.setSubject("השוואת סלי קניות בישראל + פרומפט לסוכן AI");
  const catalogLang = pdfDoc.catalog.get(PDFName.of("Lang"));
  if (!catalogLang) {
    pdfDoc.catalog.set(PDFName.of("Lang"), pdfDoc.context.obj("he-IL"));
  }
  void PDFArray; // keep import clean if needed later

  stampFooters(pdfDoc, regularFont, dateDisplay);
  return pdfDoc.save();
}

export async function downloadComparisonPdf(
  result: ComparisonResponse,
  targetStoreKey?: StoreKey
): Promise<void> {
  const bytes = await generateComparisonPdfBytes(result, targetStoreKey);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const link = document.createElement("a");
  link.href = url;
  link.download = `zolinsky-${dateStr}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
