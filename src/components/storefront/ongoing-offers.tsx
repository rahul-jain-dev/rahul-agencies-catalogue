import { ArrowRight, Tag } from "lucide-react";
import Link from "next/link";
import type { Offer } from "@/lib/storefront/data";

export function OngoingOffers({ offers }: { offers: Offer[] }) {
  if (!offers.length) return null;
  return (
    <section className="store-banner" aria-labelledby="ongoing-offers-title">
      <div className="store-section-heading">
        <h2 id="ongoing-offers-title">Ongoing offers</h2>
        <Link href="/offers" prefetch={false} className="store-text-link">View all offers <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <ul className="store-banner-list">
        {offers.map(offer => <li key={offer.id}>
          <span className="store-banner-icon"><Tag size={19} aria-hidden="true" /></span>
          <div>
            {offer.badge_text && <p className="store-banner-badge">{offer.badge_text}</p>}
            <h3>{offer.title}</h3>
            {offer.subtitle && <p>{offer.subtitle}</p>}
          </div>
        </li>)}
      </ul>
    </section>
  );
}
