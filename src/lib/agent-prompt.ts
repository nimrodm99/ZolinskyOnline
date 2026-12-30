import { getStoreInfo } from "./stores";
import type { ComparisonResponse, StoreKey } from "./types";

function formatDateHe(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}_${m}_${d}`;
}

/**
 * Generates a ready-to-copy Hebrew prompt that instructs the user's own AI agent
 * to fill the cart at the chosen supermarket chain and STOP before payment.
 */
export function buildAgentPrompt(
  result: ComparisonResponse,
  targetStoreKey?: StoreKey
): string {
  const chosenKey: StoreKey =
    targetStoreKey ??
    result.recommendation.cheapest?.key ??
    result.recommendation.winner?.key ??
    result.stores[0]?.key ??
    "shufersal";

  const store = getStoreInfo(chosenKey);
  const summary = result.summaries[chosenKey];
  const dateStamp = formatDateHe();

  const storeUrlClean = store.url.replace(/\/$/, "");
  const lines: string[] = [
    `אנא מלא עבורי עגלת קניות באתר **${store.label}** (\u2066${storeUrlClean}\u2069).`,
    "",
    `רשימת המוצרים והכמויות (${result.rows.length} פריטים):`,
  ];

  for (const row of result.rows) {
    const cell = row.stores[chosenKey];
    const parts: string[] = [`כמות: ${row.qty} ${row.unit}`];
    if (cell?.barcode) {
      parts.push(`ברקוד: ${cell.barcode}`);
    } else if (row.barcode) {
      parts.push(`ברקוד: ${row.barcode}`);
    }
    if (cell?.status === "in_stock" && cell.matchedName) {
      parts.push(`התאמה: ${cell.matchedName}`);
    }
    if (cell?.status === "in_stock" && cell.linePrice !== null) {
      parts.push(`מחיר ייחוס: ${cell.linePrice.toFixed(2)} ₪`);
    } else {
      parts.push("לא נמצא בקובץ השקיפות — חפש חלופה קרובה");
    }
    lines.push(`${row.index}. ${row.name} (${parts.join(" | ")})`);
  }

  if (summary && summary.totalPayable > 0) {
    lines.push(
      "",
      `הערכת ייחוס מזולינסקי (${store.label}): מוצרים ${summary.subtotal.toFixed(2)} ₪ + משלוח משוער ${summary.deliveryFee.toFixed(2)} ₪ = ${summary.totalPayable.toFixed(2)} ₪.`
    );
  }

  lines.push(
    "",
    "כללי ביצוע מחייבים:",
    "1. התחל באיסוף והוספת כל הפריטים לעגלה בכמויות וביחידות המדויקות שצוינו.",
    "2. אם מוצר חסר במלאי או לא נמצא — אל תדלג בשקט! ציין זאת והצע חלופה קרובה (מותג/גודל דומה ומחיר סביר).",
    "3. אם איני מחובר לאתר או נדרשת בחירת כתובת/מועד משלוח — עצור ושאל אותי.",
    `4. אם האתר מאפשר שמירת רשימה, שמור את הסל בשם: רשימת_קניות_${dateStamp}.`,
    "5. **כלל ברזל — עצור לחלוטין לפני קופה או תשלום (Checkout / Payment)!** אל תזין פרטי תשלום ואל תאשר הזמנה.",
    "6. בסיום, הצג לי את העגלה המלאה לאישור: פריטים שנוספו, כמויות, מחירים, חוסרים, דמי משלוח, מבצעים וסה\"כ לתשלום."
  );

  return lines.join("\n");
}
