"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, ImagePlus, Tags } from "lucide-react";
import { compressWebP } from "@/lib/media/compress-product-photo";
import { OFFER_POSTER_DIMENSION, OFFER_POSTER_MAX_BYTES } from "@/lib/media/offer-poster";
import { safeHttps } from "@/lib/storefront/format";

export type OfferPosterDraft = File | "remove" | null;

export function OfferPosterField({ savedUrl, disabled, uploading, onChange, onCompressing }: {
  savedUrl?: string | null;
  disabled: boolean;
  uploading: boolean;
  onChange: (poster: OfferPosterDraft) => void;
  onCompressing: (pending: boolean) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const processing = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<{ url: string; original: number; compressed: number }>();
  const [removed, setRemoved] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<string>();
  const original = safeHttps(savedUrl);
  const image = preview?.url ?? (removed ? null : original);
  const showImage = Boolean(image && failedUrl !== image);

  useEffect(() => {
    const url = preview?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [preview]);

  useEffect(() => () => processing.current?.abort(), []);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || disabled || processing.current) return;
    const task = new AbortController();
    processing.current = task;
    onCompressing(true);
    setError(undefined);
    setProgress(0);
    try {
      const compressed = await compressWebP(file, task.signal, setProgress, {
        maxDimension: OFFER_POSTER_DIMENSION,
        maxBytes: OFFER_POSTER_MAX_BYTES,
        filename: "offer.webp",
      });
      if (task.signal.aborted) return;
      setPreview({ url: URL.createObjectURL(compressed), original: file.size, compressed: compressed.size });
      setRemoved(false);
      setFailedUrl(null);
      onChange(compressed);
    } catch {
      if (!task.signal.aborted) setError("Could not prepare this poster. Try a smaller JPEG, PNG, or WebP image.");
    } finally {
      input.value = "";
      processing.current = null;
      if (!task.signal.aborted) {
        setProgress(undefined);
        onCompressing(false);
      }
    }
  }

  function remove() {
    setPreview(undefined);
    setRemoved(Boolean(original));
    setFailedUrl(null);
    setError(undefined);
    onChange(original ? "remove" : null);
  }

  return (
    <div className="admin-field admin-product-photo" data-wide="true" role="group" aria-labelledby="offer-poster-label">
      <strong id="offer-poster-label">Offer poster (optional)</strong>
      <p>Preserves original aspect ratio as WebP up to {OFFER_POSTER_DIMENSION}px and {OFFER_POSTER_MAX_BYTES / 1000} KB.</p>
      <div className="admin-product-photo-preview">
        {showImage && image ? (
          <Image src={image} alt="Offer poster preview" fill sizes="(max-width: 600px) 100vw, 320px" unoptimized
            onError={() => setFailedUrl(image)} />
        ) : (
          <Tags size={32} aria-hidden="true" />
        )}
      </div>
      {image && failedUrl === image && (
        <p className="admin-field-error" role="status">Poster preview could not be loaded. You can replace or remove it.</p>
      )}
      <input ref={gallery} type="file" accept="image/*" aria-label="Choose offer poster" hidden onChange={select} />
      <input ref={camera} type="file" accept="image/*" capture="environment" aria-label="Take offer poster photo" hidden onChange={select} />
      <div className="admin-taxonomy-actions">
        <button type="button" className="admin-button" disabled={disabled} onClick={() => gallery.current?.click()}>
          <ImagePlus size={16} aria-hidden="true" /> {image ? "Choose replacement" : "Choose poster"}
        </button>
        <button type="button" className="admin-button" disabled={disabled} onClick={() => camera.current?.click()}>
          <Camera size={16} aria-hidden="true" /> Take photo
        </button>
        {image && <button type="button" className="admin-button" disabled={disabled} onClick={remove}>Remove poster</button>}
        {(preview || removed) && <button type="button" className="admin-button" disabled={disabled} onClick={() => {
          setPreview(undefined);
          setRemoved(false);
          setFailedUrl(null);
          setError(undefined);
          onChange(null);
        }}>{original ? "Keep current poster" : "Clear selection"}</button>}
      </div>
      {preview && <p>{(preview.original / 1000).toFixed(1)} KB original · {(preview.compressed / 1000).toFixed(1)} KB WebP</p>}
      {removed && <p>The stored poster will be removed when you save.</p>}
      {progress !== undefined && <div role="status">Compressing poster <progress aria-label="Poster compression" value={progress} max={100} /></div>}
      {uploading && <div role="status">Uploading poster and saving offer <progress aria-label="Poster upload and save" /></div>}
      {error && <p role="alert" className="admin-field-error">{error}</p>}
    </div>
  );
}
