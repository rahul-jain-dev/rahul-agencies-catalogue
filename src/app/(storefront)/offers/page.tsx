import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Tags } from "lucide-react";
import { EmptyState } from "@/components/storefront/feedback";
import { OfferCard } from "@/components/storefront/offer-card";
import { getOffers } from "@/lib/storefront/data";
import { PAGE_SIZE, readPage, type SearchParams } from "@/lib/storefront/query";

export const metadata: Metadata = { title: "Offers" };

function pageHref(page: number) {
  return page === 1 ? "/offers" : `/offers?page=${page}`;
}

export default async function OffersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const page = readPage((await searchParams).page);
  const offers = await getOffers(page);
  const pages = Math.ceil(offers.total / PAGE_SIZE);

  return (
    <>
      <div className="store-page-heading">
        <div><h1>Offers</h1><p>Browse the store’s current offers.</p></div>
        <span className="store-heading-icon" aria-hidden="true"><Tags size={30} strokeWidth={1.5} /></span>
      </div>
      {offers.items.length ? <ul className="store-document-grid">
        {offers.items.map(offer => <li key={offer.id}><OfferCard offer={offer} /></li>)}
      </ul> : <EmptyState title={page > 1 ? "No offers on this page" : "No active offers"}
        action={page > 1 && <Link href="/offers" className="store-button" prefetch={false}>Back to all offers</Link>}>
        {page === 1 ? "Check back for new offers." : undefined}
      </EmptyState>}
      {offers.items.length > 0 && pages > 1 && <nav aria-label="Offer pages" className="store-pager">
        {page > 1 && <Link href={pageHref(page - 1)} className="store-button" prefetch={false}><ArrowLeft size={16} aria-hidden="true" /> Previous</Link>}
        <span>Page {page} of {pages}</span>
        {page < pages && <Link href={pageHref(page + 1)} className="store-button" prefetch={false}>Next <ArrowRight size={16} aria-hidden="true" /></Link>}
      </nav>}
    </>
  );
}
