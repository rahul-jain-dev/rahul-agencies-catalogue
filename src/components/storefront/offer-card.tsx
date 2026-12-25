"use client";

import { CalendarDays, Maximize2 } from "lucide-react";
import { useState } from "react";
import type { Offer } from "@/lib/storefront/data";
import { formatDate, safeHttps } from "@/lib/storefront/format";
import { MediaImage } from "./media";
import { Modal } from "./modal";

function OfferDates({ start, end }: { start: string | null; end: string | null }) {
  if (!start && !end) return null;
  return (
    <p className="store-offer-dates"><CalendarDays size={16} aria-hidden="true" />
      <span>{start && <>{!end && "From "}<time dateTime={start}>{formatDate(start)}</time></>}
        {end && <>{start ? " – " : "Until "}<time dateTime={end}>{formatDate(end)}</time></>}</span>
    </p>
  );
}

export function OfferCard({ offer }: { offer: Offer }) {
  const [open, setOpen] = useState(false);
  const image = safeHttps(offer.image_url);
  return (
    <article className="store-document-card store-offer-card">
      {image && <button type="button" className="store-document-media store-offer-media" aria-haspopup="dialog"
        aria-label={`Enlarge poster for ${offer.title}`} onClick={() => setOpen(true)}>
        <MediaImage url={image} alt="" sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw" />
        <span className="store-zoom-icon"><Maximize2 size={18} aria-hidden="true" /></span>
      </button>}
      <div className="store-document-content">
        {offer.badge_text && <span className="store-badge store-positive">{offer.badge_text}</span>}
        {offer.brand && <p className="store-eyebrow">{offer.brand.name}</p>}
        <h2>{offer.title}</h2>
        {offer.subtitle && <p className="store-document-description">{offer.subtitle}</p>}
        <OfferDates start={offer.starts_at} end={offer.ends_at} />
      </div>
      {open && image && <Modal title={offer.title} onClose={() => setOpen(false)}>
        <div className="store-preview-media"><MediaImage url={image} alt={`Poster for ${offer.title}`} sizes="(max-width: 639px) 100vw, 800px" /></div>
      </Modal>}
    </article>
  );
}
