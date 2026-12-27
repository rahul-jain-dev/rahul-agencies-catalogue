"use client";

import { ArrowRight, ChevronLeft, ChevronRight, Tag } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import type { Offer } from "@/lib/storefront/data";

export function OngoingOffers({ offers }: { offers: Offer[] }) {
  const list = useRef<HTMLUListElement>(null);
  if (!offers.length) return null;

  function scrollBy(direction: -1 | 1) {
    const element = list.current;
    if (!element) return;
    const distance = Math.max(240, Math.round(element.clientWidth * 0.75)) * direction;
    element.scrollBy({ left: distance, behavior: "smooth" });
  }

  return (
    <section className="store-banner" aria-labelledby="ongoing-offers-title">
      <div className="store-section-heading">
        <h2 id="ongoing-offers-title">Ongoing offers</h2>
        <div className="store-banner-controls">
          {offers.length > 1 && (
            <>
              <button type="button" className="store-button store-icon-button" aria-label="Previous offers"
                onClick={() => scrollBy(-1)}>
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <button type="button" className="store-button store-icon-button" aria-label="Next offers"
                onClick={() => scrollBy(1)}>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </>
          )}
          <Link href="/offers" prefetch={false} className="store-text-link">View all offers <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </div>
      <ul ref={list} className="store-banner-list">
        {offers.map(offer => (
          <li key={offer.id}>
            <span className="store-banner-icon"><Tag size={19} aria-hidden="true" /></span>
            <div>
              {offer.badge_text && <p className="store-banner-badge">{offer.badge_text}</p>}
              <h3>
                <Link href="/offers" prefetch={false}>{offer.title}</Link>
              </h3>
              {offer.brand && <p>{offer.brand.name}</p>}
              {offer.subtitle && <p>{offer.subtitle}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
