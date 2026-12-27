"use client";

import { ArrowDownToLine, ArrowUpRight, CalendarDays, ImageOff, Maximize2, Tag } from "lucide-react";
import Link from "next/link";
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
        {end && <>{start ? " – " : "Until "}<time dateTime={end}>{formatDate(end)}</time></>}
        {" "}IST</span>
    </p>
  );
}

function DownloadPoster({ url, title }: { url: string; title: string }) {
  const [status, setStatus] = useState<"idle" | "pending" | "failed">("idle");

  async function download() {
    setStatus("pending");
    try {
      const response = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error("Download unavailable.");
      const file = await response.blob();
      const mime = file.type.split(";")[0].trim().toLowerCase();
      if (mime !== "image/webp" || file.size > 10 * 1024 * 1024) throw new Error("Unsupported poster.");
      const objectUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      const baseName = title.replace(/[\\/:*?"<>|]/g, "-").trim() || "offer-poster";
      link.href = objectUrl;
      link.download = `${baseName}.webp`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setStatus("idle");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <>
      <button type="button" className="store-button" disabled={status === "pending"} onClick={download}>
        <ArrowDownToLine size={16} aria-hidden="true" /> {status === "pending" ? "Downloading…" : "Download"}
      </button>
      {status === "failed" && (
        <p className="store-download-error" role="status">Download unavailable. Open the file to save it from your browser.</p>
      )}
    </>
  );
}

export function OfferCard({ offer }: { offer: Offer }) {
  const [open, setOpen] = useState(false);
  const [failedCardUrl, setFailedCardUrl] = useState<string | null>(null);
  const [failedModalUrl, setFailedModalUrl] = useState<string | null>(null);
  const image = safeHttps(offer.image_url);
  const showCardImage = Boolean(image && failedCardUrl !== image);
  const showModalImage = Boolean(image && failedModalUrl !== image);

  return (
    <article className="store-document-card store-offer-card">
      {showCardImage && image ? (
        <button type="button" className="store-document-media store-offer-media" aria-haspopup="dialog"
          aria-label={`Enlarge poster for ${offer.title}`} onClick={() => setOpen(true)}>
          <MediaImage url={image} alt="" sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
            onError={() => setFailedCardUrl(image)} />
          <span className="store-zoom-icon"><Maximize2 size={18} aria-hidden="true" /></span>
        </button>
      ) : (
        <div className="store-document-media">
          <span className="store-document-icon" aria-hidden="true"><Tag size={31} strokeWidth={1.4} /></span>
        </div>
      )}
      <div className="store-document-content">
        {offer.badge_text && <span className="store-badge store-positive">{offer.badge_text}</span>}
        {offer.brand && <p className="store-eyebrow">{offer.brand.name}</p>}
        <h3>{offer.title}</h3>
        {offer.subtitle && <p className="store-document-description">{offer.subtitle}</p>}
        <OfferDates start={offer.starts_at} end={offer.ends_at} />
        <Link href={offer.brand_id && offer.brand ? `/?brand=${offer.brand_id}` : "/"} prefetch={false} className="store-text-link">
          {offer.brand_id && offer.brand ? `Browse ${offer.brand.name} products` : "Browse products"}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {open && image && (
        <Modal title={offer.title} onClose={() => setOpen(false)}>
          <div className="store-preview-media">
            {showModalImage ? (
              <MediaImage url={image} alt={`Poster for ${offer.title}`} sizes="(max-width: 639px) 100vw, 800px"
                onError={() => setFailedModalUrl(image)} />
            ) : (
              <div className="store-preview-fallback" role="status">
                <span className="store-document-icon" aria-hidden="true"><ImageOff size={28} strokeWidth={1.4} /></span>
                <p>Poster preview unavailable. Use Open in browser or Download below.</p>
              </div>
            )}
          </div>
          <div className="store-dialog-actions">
            <a href={image} target="_blank" rel="noopener noreferrer" className="store-button">
              Open in browser <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <DownloadPoster url={image} title={offer.title} />
          </div>
        </Modal>
      )}
    </article>
  );
}
