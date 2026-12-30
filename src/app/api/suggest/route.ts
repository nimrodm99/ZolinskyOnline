import { NextRequest, NextResponse } from "next/server";
import { suggestPublicProducts } from "@/lib/price-source";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") || "";
  if (q.trim().length < 2) {
    return NextResponse.json({ suggestions: [] });
  }
  try {
    const suggestions = await suggestPublicProducts(q, 8);
    return NextResponse.json(
      { suggestions },
      { headers: { "Cache-Control": "public, max-age=120" } }
    );
  } catch (err) {
    console.error("Suggest API error:", err);
    return NextResponse.json({ suggestions: [] });
  }
}
