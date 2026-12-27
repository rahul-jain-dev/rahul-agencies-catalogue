import { Package } from "lucide-react";
import Link from "next/link";
import { z } from "zod";
import { AdminHeading } from "@/components/admin/admin-heading";
import { ProductEntry } from "@/components/admin/product-entry";
import { entryProduct, productStockFilter } from "@/lib/admin/products";
import type { TaxonomyOption } from "@/lib/admin/taxonomy";
import { requireAdmin } from "@/lib/auth/admin";
import { PAGE_SIZE, filterQuery, readFilters, readPage, type SearchParams } from "@/lib/storefront/query";

function unique(options: (TaxonomyOption | null)[]) {
  const items = new Map<string, TaxonomyOption>();
  for (const option of options) {
    if (option && !items.has(option.id)) items.set(option.id, option);
  }
  return [...items.values()].slice(0, 5);
}

export default async function ProductsAdminPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { client } = await requireAdmin();
  const params = await searchParams;
  const filters = readFilters(params, true);
  const { q, brand, category } = filters;
  const stock = productStockFilter(params.stock);
  const page = readPage(params.page);
  const [products, recent, selectedBrand, selectedCategory] = await Promise.all([
    client.rpc("search_products", {
      p_search: q || null, p_brand_id: brand || null, p_category_id: category || null,
      p_in_stock: stock ? stock === "in" : null, p_page: page,
    }).single(),
    client.from("products").select("brand:brands(id,name),category:categories(id,name)")
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(24)
      .overrideTypes<{ brand: TaxonomyOption | null; category: TaxonomyOption | null }[]>(),
    brand ? client.from("brands").select("id,name").eq("id", brand).maybeSingle<TaxonomyOption>() : null,
    category ? client.from("categories").select("id,name").eq("id", category).maybeSingle<TaxonomyOption>() : null,
  ]);
  const list = z.object({ items: entryProduct.array().max(PAGE_SIZE), total_count: z.number().int().nonnegative() }).safeParse(products.data);
  const data = !products.error && list.success ? list.data : null;
  const pages = Math.max(1, Math.ceil((data?.total_count ?? 0) / PAGE_SIZE));
  const filterParams = filterQuery(filters);
  if (stock) filterParams.set("stock", stock);
  const filterKey = filterParams.toString();
  function href(target: number) {
    const query = new URLSearchParams(filterKey);
    if (target > 1) query.set("page", String(target));
    return `/admin/products?${query}`;
  }

  return (
    <>
      <AdminHeading title="Products" icon={Package} />
      <ProductEntry entries={data?.items ?? null} total={data?.total_count}
        q={q} stock={stock} filterKey={filterKey}
        selectedBrand={selectedBrand?.data ?? null} selectedCategory={selectedCategory?.data ?? null}
        recentBrands={unique((recent.data ?? []).map(row => row.brand))}
        recentCategories={unique((recent.data ?? []).map(row => row.category))} />
      {data && (pages > 1 || page > 1) && <nav className="admin-taxonomy-pager" aria-label="Product pages">
        {page > pages ? <Link className="admin-button" prefetch={false} href={href(pages)}>Back to available products</Link> : <>
          {page > 1 && <Link className="admin-button" prefetch={false} href={href(page - 1)}>Previous</Link>}
          <span>Page {page} of {pages}</span>
          {page < pages && <Link className="admin-button" prefetch={false} href={href(page + 1)}>Next</Link>}
        </>}
      </nav>}
    </>
  );
}
