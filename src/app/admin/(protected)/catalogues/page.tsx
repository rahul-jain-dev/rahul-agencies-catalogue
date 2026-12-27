import { BookOpen } from "lucide-react";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/admin-heading";
import { CatalogueManager } from "@/components/admin/catalogue-manager";
import { getAdminCatalogues } from "@/lib/admin/catalogue-data";
import type { TaxonomyOption } from "@/lib/admin/taxonomy";
import { requireAdmin } from "@/lib/auth/admin";
import { filterQuery, PAGE_SIZE, readFilters, readPage, type SearchParams } from "@/lib/storefront/query";

export default async function CataloguesAdminPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { client } = await requireAdmin();
  const params = await searchParams;
  const filters = readFilters(params, false);
  const { q, brand } = filters;
  const page = readPage(params.page);
  const [catalogues, selectedBrand] = await Promise.all([
    getAdminCatalogues(client, filters, page),
    brand ? client.from("brands").select("id,name").eq("id", brand).maybeSingle<TaxonomyOption>() : null,
  ]);
  const entries = catalogues?.entries ?? null;
  const total = catalogues?.total ?? null;
  const pages = Math.max(1, Math.ceil((total ?? 0) / PAGE_SIZE));
  const filterKey = filterQuery(filters).toString();

  function href(target: number) {
    const query = new URLSearchParams(filterKey);
    if (target > 1) query.set("page", String(target));
    return query.size ? `/admin/catalogues?${query}` : "/admin/catalogues";
  }

  return (
    <>
      <AdminHeading title="Company Catalogues" icon={BookOpen} />
      <CatalogueManager entries={entries} total={total} q={q} filterKey={filterKey}
        selectedBrand={selectedBrand?.data ?? null} />
      {entries && (pages > 1 || page > 1) && <nav className="admin-taxonomy-pager" aria-label="Catalogue pages">
        {page > pages ? <Link className="admin-button" prefetch={false} href={href(pages)}>Back to available catalogues</Link> : <>
          {page > 1 && <Link className="admin-button" prefetch={false} href={href(page - 1)}>Previous</Link>}
          <span>Page {page} of {pages}</span>
          {page < pages && <Link className="admin-button" prefetch={false} href={href(page + 1)}>Next</Link>}
        </>}
      </nav>}
    </>
  );
}
