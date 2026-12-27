"use client";

import { ArrowDownToLine, ArrowUpRight, FileImage, FileText, ImageOff, Link2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Catalogue } from "@/lib/storefront/data";
import { formatDate, safeHttps } from "@/lib/storefront/format";
import { MediaImage } from "./media";
import { Modal } from "./modal";

function Download({ url, title, type }: { url: string; title: string; type: "pdf" | "image" }) {
  const [status, setStatus] = useState<"idle" | "pending" | "failed">("idle");

  async function download() {
    setStatus("pending");
    try {
      const response = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error("Download unavailable.");
      const file = await response.blob();
      const contentType = type === "pdf" ? "application/pdf" : "image/webp";
      const mime = file.type.split(";")[0].trim().toLowerCase();
      if (mime !== contentType || file.size > 10 * 1024 * 1024) throw new Error("Unsupported catalogue.");
      const objectUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      const baseName = title.replace(/[\\/:*?"<>|]/g, "-").trim() || "catalogue";
      link.href = objectUrl;
      link.download = `${baseName}.${type === "pdf" ? "pdf" : "webp"}`;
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
      {status === "failed" && <p className="store-download-error" role="status">Download unavailable. Open the file to save it from your browser.</p>}
    </>
  );
}

export function CatalogueCard({ catalogue }: { catalogue: Catalogue }) {
  const [open, setOpen] = useState(false);
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);
  const { title, description, file_type: type, brand, brand_id, updated_at } = catalogue;
  const url = safeHttps(catalogue.file_url);
  const cover = safeHttps(catalogue.cover_url) || (type === "image" ? url : null);
  const showCover = Boolean(cover && failedCoverUrl !== cover);
  const showPreviewImage = Boolean(url && failedPreviewUrl !== url);
  const Icon = type === "pdf" ? FileText : type === "image" ? FileImage : Link2;

  return (
    <article className="store-document-card">
      <div className="store-document-media">
        {showCover && cover ? (
          <MediaImage
            url={cover}
            alt=""
            sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
            onError={() => setFailedCoverUrl(cover)}
          />
        ) : (
          <span className="store-document-icon" aria-hidden="true"><Icon size={31} strokeWidth={1.4} /></span>
        )}
        <span className="store-badge store-file-badge">
          <Icon size={12} aria-hidden="true" />
          {type.toUpperCase()}
        </span>
      </div>
      <div className="store-document-content">
        <p className="store-eyebrow">{brand.name} <span aria-hidden="true">·</span> <time dateTime={updated_at}>{formatDate(updated_at)}</time></p>
        <h3>{title}</h3>
        {description && <p className="store-document-description">{description}</p>}
        <div className="store-document-actions">
          {url && (type === "link" ?
            <a href={url} target="_blank" rel="noopener noreferrer" className="store-button store-button-primary">View catalogue <ArrowUpRight size={16} aria-hidden="true" /></a> :
            <button type="button" className="store-button store-button-primary" aria-haspopup="dialog" onClick={() => setOpen(true)}>View catalogue</button>)}
          {url && type !== "link" && <Download url={url} title={title} type={type} />}
          {!url && <p className="store-download-error">File unavailable.</p>}
        </div>
        <Link href={`/?brand=${brand_id}`} prefetch={false} className="store-text-link">Browse {brand.name} products <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
      {open && url && type !== "link" && <Modal title={title} onClose={() => setOpen(false)}>
        {type === "pdf" ? (
          catalogue.embeddable ? (
            <>
              <iframe className="store-pdf" src={url} title={title} referrerPolicy="no-referrer" />
              <p className="store-pdf-note">
                If the PDF preview does not load on your device, open it in your browser or download it below.
              </p>
            </>
          ) : (
            <div className="store-preview-media">
              <div className="store-preview-fallback" role="status">
                <span className="store-document-icon" aria-hidden="true"><FileText size={28} strokeWidth={1.4} /></span>
                <p>Inline preview is unavailable for this PDF. Open it in your browser or download it below.</p>
              </div>
            </div>
          )
        ) : (
          <div className="store-preview-media">
            {showPreviewImage ? (
              <MediaImage
                url={url}
                alt={title}
                sizes="(max-width: 639px) 100vw, 800px"
                onError={() => setFailedPreviewUrl(url)}
              />
            ) : (
              <div className="store-preview-fallback" role="status">
                <span className="store-document-icon" aria-hidden="true"><ImageOff size={28} strokeWidth={1.4} /></span>
                <p>Image preview unavailable. Use Open in browser or Download below.</p>
              </div>
            )}
          </div>
        )}
        <div className="store-dialog-actions">
          <a href={url} target="_blank" rel="noopener noreferrer"
            className={`store-button${type === "pdf" ? " store-button-primary" : ""}`}>
            Open in browser <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <Download url={url} title={title} type={type} />
        </div>
      </Modal>}
    </article>
  );
}
