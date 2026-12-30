import { NextResponse } from "next/server";
import { getPublicCatalogMeta } from "@/lib/price-source";

export const runtime = "nodejs";

export async function GET() {
  try {
    const meta = await getPublicCatalogMeta();
    return NextResponse.json(meta, {
      headers: { "Cache-Control": "public, max-age=300, s-maxage=1800" },
    });
  } catch (err) {
    console.error("Catalog meta API error:", err);
    return NextResponse.json({ error: "Failed to read catalog meta" }, { status: 500 });
  }
}
