import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { Browse } from "@/components/storefront/browse";
import { getCatalogueBrands, getCatalogues } from "@/lib/storefront/data";
import { filterQuery, readFilters, type SearchParams } from "@/lib/storefront/query";

export const metadata: Metadata = { title: "Company Catalogues" };

export default async function CataloguesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = readFilters(await searchParams, false);
  const [brands, results] = await Promise.all([
    getCatalogueBrands().catch(() => null), getCatalogues(filters, 1).catch(() => null),
  ]);
  return (
    <>
      <div className="store-page-heading">
        <div><h1>Company Catalogues</h1><p>Find brochures and product ranges from the brands we carry.</p></div>
        <span className="store-heading-icon" aria-hidden="true"><BookOpen size={30} strokeWidth={1.5} /></span>
      </div>
      <Browse key={filterQuery(filters).toString()} collection="catalogues" initialFilters={filters} initialResults={results}
        brands={brands ?? []} filterOptionsFailed={!brands} />
    </>
  );
}
