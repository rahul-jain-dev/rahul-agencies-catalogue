"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { compressWebP } from "@/lib/media/compress-product-photo";
import { catalogueCover, catalogueImage, cataloguePdfLimitMessage, cataloguePdfMaxBytes, isCataloguePdf } from "@/lib/media/catalogue-media";
import { safeHttps } from "@/lib/storefront/format";

export type CatalogueFileDraft = File | "remove" | null;

export function CatalogueFileField({ kind, savedUrl, disabled, onChange, onPreparing }: {
  kind: "pdf" | "image" | "cover";
  savedUrl?: string | null;
  disabled: boolean;
  onChange: (draft: CatalogueFileDraft) => void;
  onPreparing: (pending: boolean) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const processing = useRef<AbortController | null>(null);
  const [selection, setSelection] = useState<{ file: File; url: string }>();
  const [removed, setRemoved] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<string>();
  const original = safeHttps(savedUrl);
  const preview = selection?.url ?? (removed ? null : original);
  const profile = kind === "cover" ? catalogueCover : catalogueImage;
  const label = kind === "pdf" ? "Catalogue PDF" : kind === "image" ? "Catalogue image" : "Cover thumbnail (optional)";

  useEffect(() => {
    const url = selection?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [selection]);
  useEffect(() => () => processing.current?.abort(), []);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const field = event.currentTarget;
    const file = field.files?.[0];
    if (!file || disabled || processing.current) return;
    field.value = "";
    setError(undefined);
    if (kind === "pdf" && file.size > cataloguePdfMaxBytes) {
      setError(cataloguePdfLimitMessage);
      return;
    }

    const task = new AbortController();
    processing.current = task;
    onPreparing(true);
    setProgress(0);
    try {
      let prepared: File;
      if (kind === "pdf") {
        if ((file.type && file.type !== "application/pdf") || !isCataloguePdf(await file.arrayBuffer())) {
          throw new Error("Invalid PDF");
        }
        prepared = file.type ? file : new File([file], file.name, { type: "application/pdf" });
      } else {
        prepared = await compressWebP(file, task.signal, setProgress, profile);
      }
      if (task.signal.aborted) return;
      setSelection({ file: prepared, url: URL.createObjectURL(prepared) });
      setRemoved(false);
      onChange(prepared);
    } catch {
      if (!task.signal.aborted) setError(kind === "pdf"
        ? "This PDF could not be read. Export it as a new PDF or use an external HTTPS link."
        : "This image could not be prepared. Try a smaller JPEG, PNG, or WebP.");
    } finally {
      processing.current = null;
      if (!task.signal.aborted) {
        setProgress(undefined);
        onPreparing(false);
      }
    }
  }

  function clear(remove: boolean) {
    setSelection(undefined);
    setRemoved(remove);
    setError(undefined);
    onChange(remove ? "remove" : null);
  }

  return (
    <div className="admin-field" data-wide="true" role="group" aria-labelledby={id}>
      <strong id={id}>{label}</strong>
      <p>{kind === "pdf" ? cataloguePdfLimitMessage : `WebP up to ${profile.maxDimension}px and ${profile.maxBytes / 1000} KB.`}</p>
      {preview && (kind === "pdf"
        ? <p><a className="admin-button" href={preview} target="_blank" rel="noopener noreferrer">Preview PDF (new tab)</a></p>
        : <div className="admin-product-photo-preview">
          <Image src={preview} alt={kind === "cover" ? "Cover preview" : "Catalogue image preview"}
            fill sizes="(max-width: 600px) 100vw, 320px" unoptimized />
        </div>)}
      {selection && <p>{selection.file.name} · {(selection.file.size / 1000).toFixed(1)} KB</p>}
      {removed && <p>The current cover will be removed when you save.</p>}
      <input type="file" ref={input} accept={kind === "pdf" ? "application/pdf,.pdf" : "image/jpeg,image/png,image/webp"}
        aria-label={label} hidden onChange={choose} />
      <div className="admin-taxonomy-actions">
        <button className="admin-button" type="button" disabled={disabled} onClick={() => input.current?.click()}>
          {preview ? "Choose replacement" : kind === "pdf" ? "Choose PDF" : kind === "cover" ? "Choose cover" : "Choose image"}
        </button>
        {kind === "cover" && original && !removed && <button className="admin-button" type="button"
          disabled={disabled} onClick={() => clear(true)}>Remove cover</button>}
        {(selection || removed) && <button className="admin-button" type="button" disabled={disabled}
          onClick={() => clear(false)}>{original ? "Keep current file" : "Clear selection"}</button>}
      </div>
      {progress !== undefined && <div role="status">{kind === "pdf" ? "Checking PDF…" : <>Compressing image <progress aria-label="Image compression" value={progress} max={100} /></>}</div>}
      {error && <p role="alert" className="admin-field-error">{error}</p>}
    </div>
  );
}
