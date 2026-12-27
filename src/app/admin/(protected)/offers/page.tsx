import { Tags } from "lucide-react";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/admin-heading";
import { OfferManager } from "@/components/admin/offer-manager";
import { getAdminOffers } from "@/lib/admin/offer-data";
import { offerFilterQuery, readOfferFilters } from "@/lib/admin/offers";
import type { TaxonomyOption } from "@/lib/admin/taxonomy";
import { requireAdmin } from "@/lib/auth/admin";
import { PAGE_SIZE, readPage, type SearchParams } from "@/lib/storefront/query";

export default async function OffersAdminPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { client } = await requireAdmin();
  const params = await searchParams;
  const filters = readOfferFilters(params);
  const { q, status, brand } = filters;
  const page = readPage(params.page);
  const [offers, selectedBrand] = await Promise.all([
    getAdminOffers(client, filters, page),
    brand ? client.from("brands").select("id,name").eq("id", brand).maybeSingle<TaxonomyOption>() : null,
  ]);
  const entries = offers?.entries ?? null;
  const total = offers?.total ?? null;
  const pages = Math.max(1, Math.ceil((total ?? 0) / PAGE_SIZE));
  const filterKey = offerFilterQuery(filters).toString();

  function href(target: number) {
    const query = new URLSearchParams(filterKey);
    if (target > 1) query.set("page", String(target));
    return query.size ? `/admin/offers?${query}` : "/admin/offers";
  }

  return (
    <>
      <AdminHeading title="Offers" icon={Tags} />
      <OfferManager entries={entries} total={total} q={q} status={status} filterKey={filterKey}
        selectedBrand={selectedBrand?.data ?? null} />
      {entries && (pages > 1 || page > 1) && <nav className="admin-taxonomy-pager" aria-label="Offer pages">
        {page > pages ? <Link className="admin-button" prefetch={false} href={href(pages)}>Back to available offers</Link> : <>
          {page > 1 && <Link className="admin-button" prefetch={false} href={href(page - 1)}>Previous</Link>}
          <span>Page {page} of {pages}</span>
          {page < pages && <Link className="admin-button" prefetch={false} href={href(page + 1)}>Next</Link>}
        </>}
      </nav>}
    </>
  );
}
