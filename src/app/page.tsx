import { ZolinskyApp } from "@/components/ZolinskyApp";
import { getPublicCatalogMeta } from "@/lib/price-source";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const meta = await getPublicCatalogMeta().catch(() => null);
  return <ZolinskyApp initialMeta={meta} />;
}
