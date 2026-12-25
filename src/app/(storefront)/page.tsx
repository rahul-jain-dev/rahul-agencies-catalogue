import { Boxes, LayoutGrid, Package, Tags } from "lucide-react";
import { Browse } from "@/components/storefront/browse";
import { OngoingOffers } from "@/components/storefront/ongoing-offers";
import { getOffers, getProductCount, getProductFilters, getProducts, getStoreSettings } from "@/lib/storefront/data";
import { filterQuery, readFilters, type SearchParams } from "@/lib/storefront/query";

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = readFilters(await searchParams, true);
  const query = filterQuery(filters).toString();
  const [results, options, banner, settings, total] = await Promise.all([
    getProducts(filters, 1).catch(() => null), getProductFilters().catch(() => null),
    getOffers(1, true).catch(() => null), getStoreSettings().catch(() => null),
    query ? getProductCount().catch(() => null) : Promise.resolve(null),
  ]);
  const stats = [
    { name: "Products", count: query ? total : results?.total, icon: Package },
    { name: "Brands", count: options?.brands.length, icon: Tags },
    { name: "Categories", count: options?.categories.length, icon: LayoutGrid },
  ];

  return (
    <>
      <div className="store-page-heading store-catalog-heading">
        <div>
          <h1>Product Catalog</h1>
          <p>{settings?.website_description || "Search products and browse by brand or category."}</p>
        </div>
        <span className="store-heading-icon" aria-hidden="true"><Boxes size={30} strokeWidth={1.5} /></span>
      </div>
      {stats.some(({ count }) => count != null) && <dl className="store-stats">
        {stats.map(({ name, count, icon: Icon }) => count == null ? null : <div key={name}>
          <span aria-hidden="true"><Icon size={19} strokeWidth={1.75} /></span>
          <div><dt>{name}</dt><dd>{count.toLocaleString("en-IN")}</dd></div>
        </div>)}
      </dl>}
      <OngoingOffers offers={banner?.items ?? []} />
      <Browse key={query} collection="products" initialFilters={filters} initialResults={results}
        brands={options?.brands ?? []} categories={options?.categories ?? []} filterOptionsFailed={!options} />
    </>
  );
}
