"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { changeCatalogue } from "@/actions/catalogues";
import { catalogueLimits, type AdminCatalogue, type CatalogueFeedback, type CatalogueSource } from "@/lib/admin/catalogues";
import type { TaxonomyOption } from "@/lib/admin/taxonomy";
import { cataloguePdfLimitMessage } from "@/lib/media/catalogue-media";
import { safeHttps } from "@/lib/storefront/format";
import { CatalogueFileField, type CatalogueFileDraft } from "./catalogue-file-field";
import { CatalogueFilters } from "./catalogue-filters";
import { ProductCombobox } from "./product-combobox";

const sourceLabels = { link: "External link", pdf: "PDF", image: "Image" };

export function CatalogueManager({ entries, total, q, filterKey, selectedBrand }: {
  entries: AdminCatalogue[] | null;
  total: number | null;
  q: string;
  filterKey: string;
  selectedBrand: TaxonomyOption | null;
}) {
  const [draft, setDraft] = useState<AdminCatalogue | null>(null);
  const [draftKey, setDraftKey] = useState(0);
  const [brand, setBrand] = useState<TaxonomyOption | null>(null);
  const [source, setSource] = useState<CatalogueSource>("link");
  const [media, setMedia] = useState<CatalogueFileDraft>(null);
  const [cover, setCover] = useState<CatalogueFileDraft>(null);
  const [busy, setBusy] = useState<"brand" | "prepare" | "save" | "visibility" | "delete" | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<CatalogueFeedback>();
  const [listFeedback, setListFeedback] = useState<CatalogueFeedback>();
  const [deleteFeedback, setDeleteFeedback] = useState<string>();
  const [target, setTarget] = useState<AdminCatalogue | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const createId = useRef<string | null>(null);
  const lock = useRef(false);
  const router = useRouter();

  useEffect(() => {
    if (!target || !dialog.current) return;
    const element = dialog.current;
    element.showModal();
    cancelDelete.current?.focus();
    return () => element.close();
  }, [target]);

  function resetDraft(entry: AdminCatalogue | null) {
    setDraft(entry);
    setBrand(entry?.brand ?? null);
    setSource(entry?.file_type ?? "link");
    setMedia(null);
    setCover(null);
    setDraftKey(key => key + 1);
    createId.current = null;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || busy) return;
    if (!brand) {
      setSaveFeedback({ message: "Select a brand before saving." });
      return;
    }
    const fields = new FormData(event.currentTarget);
    if (source !== "link" && source !== draft?.file_type && !(media instanceof File)) {
      setSaveFeedback({ message: source === "pdf" ? "Choose a PDF to upload." : "Choose a catalogue image to upload." });
      return;
    }
    if (media instanceof File) fields.set("media_file", media);
    if (cover instanceof File) fields.set("cover_file", cover);
    if (cover === "remove") fields.set("remove_cover", "yes");
    if (draft) {
      fields.set("id", draft.id);
      fields.set("updated_at", draft.updated_at);
    } else {
      createId.current ??= crypto.randomUUID();
      fields.set("id", createId.current);
    }
    lock.current = true;
    setBusy("save");
    setSaveFeedback(undefined);
    try {
      const response = await fetch("/admin/catalogues/save", { method: "POST", body: fields, credentials: "same-origin" });
      const result: CatalogueFeedback = response.status === 413
        ? { message: cataloguePdfLimitMessage } : await response.json();
      setSaveFeedback(result);
      if (result.success) {
        resetDraft(null);
        router.refresh();
      }
    } catch {
      setSaveFeedback({ message: "The save could not be confirmed. Check the list before retrying." });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  async function change(entry: AdminCatalogue, intent: "visibility" | "delete") {
    if (lock.current || busy) return;
    lock.current = true;
    setBusy(intent);
    setListFeedback(undefined);
    setDeleteFeedback(undefined);
    try {
      const result = await changeCatalogue({
        id: entry.id, updated_at: entry.updated_at, intent, is_active: !entry.is_active,
      });
      if (intent === "delete" && !result.success) {
        setDeleteFeedback(result.message);
        return;
      }
      if (intent === "delete") {
        dialog.current?.close();
        setTarget(null);
        listHeading.current?.focus();
      }
      setListFeedback(result);
    } catch {
      const message = "The change could not be confirmed. Check the list before retrying.";
      if (intent === "delete") setDeleteFeedback(message);
      else setListFeedback({ message });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  return (
    <>
      <form method="post" className="admin-panel admin-product-entry" aria-labelledby="catalogue-entry-title"
        ref={form} tabIndex={-1} onSubmit={save}>
        <h2 id="catalogue-entry-title">{draft ? "Edit catalogue" : "Add catalogue"}</h2>
        <fieldset key={draftKey} className="admin-fields" disabled={Boolean(busy && busy !== "brand")}>
          <div className="admin-field">
            <label htmlFor="catalogue-title">Catalogue title</label>
            <input id="catalogue-title" name="title" required maxLength={catalogueLimits.title} defaultValue={draft?.title} />
          </div>
          <ProductCombobox kind="brands" fieldName="brand_id" value={brand} recent={[]} onChange={setBrand}
            onCreating={creating => setBusy(creating ? "brand" : null)} disabled={Boolean(busy)} />
          <div className="admin-field" data-wide="true">
            <label htmlFor="catalogue-description">Description (optional)</label>
            <textarea id="catalogue-description" name="description" maxLength={catalogueLimits.description}
              defaultValue={draft?.description ?? ""} />
          </div>
          <div className="admin-field" data-wide="true">
            <label htmlFor="catalogue-source">Catalogue source</label>
            <select id="catalogue-source" name="file_type" value={source} onChange={event => {
              setSource(event.target.value as CatalogueSource);
              setMedia(null);
              setSaveFeedback(undefined);
            }}>
              <option value="link">External HTTPS link</option>
              <option value="pdf">Upload PDF</option>
              <option value="image">Upload image</option>
            </select>
          </div>
          {source === "link" ? <div className="admin-field" data-wide="true">
            <label htmlFor="catalogue-url">External catalogue URL</label>
            <input id="catalogue-url" name="file_url" type="url" required maxLength={catalogueLimits.url}
              placeholder="https://" defaultValue={draft?.file_type === "link" ? draft.file_url : undefined} />
          </div> : <CatalogueFileField key={source} kind={source}
            savedUrl={draft?.file_type === source ? draft.file_url : null}
            disabled={Boolean(busy)} onChange={setMedia} onPreparing={pending => setBusy(pending ? "prepare" : null)} />}
          <CatalogueFileField kind="cover" savedUrl={draft?.cover_url}
            disabled={Boolean(busy)} onChange={setCover} onPreparing={pending => setBusy(pending ? "prepare" : null)} />
          <label className="admin-product-stock">
            <input type="checkbox" name="is_active" defaultChecked={draft?.is_active ?? true} /> Publish on storefront
          </label>
        </fieldset>
        <div className="admin-taxonomy-actions">
          <button className="admin-button admin-button-primary" type="submit" disabled={Boolean(busy)}>
            {busy === "save" ? (media || cover instanceof File ? "Uploading and saving…" : "Saving…")
              : draft ? "Save changes" : "Add catalogue"}
          </button>
          <button className="admin-button" type="button" disabled={Boolean(busy)} onClick={() => {
            resetDraft(null);
            setSaveFeedback(undefined);
          }}>{draft ? "Cancel edit" : "Clear draft"}</button>
        </div>
        <p role="status" className="admin-message admin-taxonomy-feedback" data-success={saveFeedback?.success && !saveFeedback.warning}>
          {saveFeedback?.message}{saveFeedback?.warning && ` ${saveFeedback.warning}`}
        </p>
      </form>

      <CatalogueFilters key={filterKey} q={q} selectedBrand={selectedBrand} filtered={Boolean(filterKey)} disabled={Boolean(busy)} />

      <section className="admin-panel admin-taxonomy-list" aria-labelledby="catalogue-list-label">
        <div className="admin-taxonomy-list-heading">
          <h2 id="catalogue-list-label" ref={listHeading} tabIndex={-1}>Manage catalogues</h2>
          {total !== null && <span>{total} {total === 1 ? "catalogue" : "catalogues"}</span>}
        </div>
        <p role="status" className="admin-message admin-taxonomy-feedback" data-success={listFeedback?.success && !listFeedback.warning}>
          {listFeedback?.message}{listFeedback?.warning && ` ${listFeedback.warning}`}
        </p>
        {entries?.length ? <ul>
          {entries.map(entry => {
            const href = safeHttps(entry.file_url);
            const photo = safeHttps(entry.cover_url) || (entry.file_type === "image" ? href : null);
            const editing = draft?.id === entry.id;
            return (
              <li key={entry.id} className="admin-taxonomy-row admin-catalogue-row">
                <div>
                  <div className="admin-product-identity">
                    {photo && <div className="admin-product-thumbnail">
                      <Image src={photo} alt="" fill sizes="52px" unoptimized />
                    </div>}
                    <div>
                      <h3>{entry.title}</h3>
                      <p>{entry.brand.name} · {sourceLabels[entry.file_type]}</p>
                    </div>
                  </div>
                  {entry.description && <p className="admin-catalogue-description">{entry.description}</p>}
                  {href && <a className="admin-button" href={href} target="_blank" rel="noopener noreferrer"
                    aria-label={`Open catalogue for ${entry.title} (new tab)`}>{entry.file_type === "link" ? "Open link" : "Open file"}</a>}
                </div>
                <p className="admin-catalogue-status" data-active={entry.is_active}>{entry.is_active ? "Active" : "Hidden"}</p>
                <div className="admin-product-row-actions">
                  <button className="admin-button" type="button" disabled={Boolean(busy)} aria-label={`Edit ${entry.title}`}
                    onClick={() => {
                      resetDraft(entry);
                      setSaveFeedback(undefined);
                      form.current?.focus();
                    }}>Edit</button>
                  <button className="admin-button" type="button" disabled={Boolean(busy) || editing}
                    aria-label={`${entry.is_active ? "Hide" : "Publish"} ${entry.title}`}
                    onClick={() => change(entry, "visibility")}>{entry.is_active ? "Hide" : "Publish"}</button>
                  <button className="admin-button admin-button-danger" type="button"
                    disabled={Boolean(busy) || editing} aria-label={`Delete ${entry.title}`} onClick={() => {
                      setDeleteFeedback(undefined);
                      setTarget(entry);
                    }}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul> : <p className="admin-taxonomy-empty">{entries
          ? "No catalogues on this page." : "Catalogues could not be loaded. Reload to try again."}</p>}
      </section>

      {target && <dialog ref={dialog} className="admin-taxonomy-dialog"
        aria-labelledby="catalogue-delete-title" aria-describedby="catalogue-delete-description"
        onCancel={event => { event.preventDefault(); if (!busy) setTarget(null); }}>
        <div className="admin-taxonomy-dialog-body">
          <h2 id="catalogue-delete-title">Delete catalogue</h2>
          <p id="catalogue-delete-description">Permanently delete <strong>{target.title}</strong>?</p>
          <p role="status" className="admin-message admin-taxonomy-feedback">{deleteFeedback}</p>
          <div className="admin-taxonomy-dialog-actions">
            <button ref={cancelDelete} className="admin-button" type="button" disabled={Boolean(busy)}
              onClick={() => setTarget(null)}>Cancel</button>
            <button className="admin-button admin-button-danger" type="button" disabled={Boolean(busy)}
              onClick={() => change(target, "delete")}>{busy === "delete" ? "Deleting…" : "Delete catalogue"}</button>
          </div>
        </div>
      </dialog>}
    </>
  );
}
