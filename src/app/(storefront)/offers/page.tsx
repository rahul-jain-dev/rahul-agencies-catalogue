import type { Metadata } from "next";
import { ArrowLeft, Tags } from "lucide-react";
import Link from "next/link";
import { Browse } from "@/components/storefront/browse";
import { getOfferBrands, getOffers } from "@/lib/storefront/data";
import { filterQuery, readFilters, type SearchParams } from "@/lib/storefront/query";

export const metadata: Metadata = { title: "Offers" };

export default async function OffersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = readFilters(await searchParams, false);
  const [brands, results] = await Promise.all([
    getOfferBrands().catch(() => null),
    getOffers(filters, 1).catch(() => null),
  ]);

  return (
    <>
      <div className="store-page-heading">
        <div>
          <h1>Offers</h1>
          <p>Browse the store’s current offers and promotional announcements.</p>
          <Link href="/" prefetch={false} className="store-text-link">
            <ArrowLeft size={16} aria-hidden="true" /> Back to product catalog
          </Link>
        </div>
        <span className="store-heading-icon" aria-hidden="true"><Tags size={30} strokeWidth={1.5} /></span>
      </div>
      <Browse key={filterQuery(filters).toString()} collection="offers" initialFilters={filters}
        initialResults={results} brands={brands ?? []} filterOptionsFailed={!brands} />
    </>
  );
}
