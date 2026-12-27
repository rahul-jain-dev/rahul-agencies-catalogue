"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Tags } from "lucide-react";
import { changeOffer } from "@/actions/offers";
import {
  formatIstDateTime, getOfferStatus, offerLimits, utcToIstInput,
  type AdminOffer, type OfferFeedback, type OfferFilterStatus, type OfferStatus,
} from "@/lib/admin/offers";
import type { TaxonomyOption } from "@/lib/admin/taxonomy";
import { offerPosterLimitMessage } from "@/lib/media/offer-poster";
import { safeHttps } from "@/lib/storefront/format";
import { OfferFilters } from "./offer-filters";
import { OfferPosterField, type OfferPosterDraft } from "./offer-poster-field";
import { ProductCombobox } from "./product-combobox";

const statusLabels: Record<OfferStatus, string> = {
  active: "Active",
  scheduled: "Scheduled",
  expired: "Expired",
  hidden: "Hidden",
};

function scheduleSummary(startsAt: string | null, endsAt: string | null) {
  if (!startsAt && !endsAt) return "No date limits (active whenever published)";
  if (startsAt && endsAt) return `${formatIstDateTime(startsAt)} – ${formatIstDateTime(endsAt)} IST`;
  if (startsAt) return `From ${formatIstDateTime(startsAt)} IST`;
  return `Until ${formatIstDateTime(endsAt!)} IST`;
}

function OfferThumbnail({ url }: { url: string | null }) {
  const [failed, setFailed] = useState(false);
  const src = safeHttps(url);
  if (!src || failed) {
    return <div className="admin-product-thumbnail" aria-hidden="true"><Tags size={18} /></div>;
  }
  return (
    <div className="admin-product-thumbnail">
      <Image src={src} alt="" fill sizes="52px" unoptimized onError={() => setFailed(true)} />
    </div>
  );
}

export function OfferManager({ entries, total, q, status, filterKey, selectedBrand }: {
  entries: AdminOffer[] | null;
  total: number | null;
  q: string;
  status: OfferFilterStatus;
  filterKey: string;
  selectedBrand: TaxonomyOption | null;
}) {
  const [draft, setDraft] = useState<AdminOffer | null>(null);
  const [draftKey, setDraftKey] = useState(0);
  const [brand, setBrand] = useState<TaxonomyOption | null>(null);
  const [poster, setPoster] = useState<OfferPosterDraft>(null);
  const [busy, setBusy] = useState<"brand" | "prepare" | "save" | "visibility" | "delete" | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<OfferFeedback>();
  const [listFeedback, setListFeedback] = useState<OfferFeedback>();
  const [deleteFeedback, setDeleteFeedback] = useState<string>();
  const [target, setTarget] = useState<AdminOffer | null>(null);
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

  function resetDraft(entry: AdminOffer | null) {
    setDraft(entry);
    setBrand(entry?.brand ?? null);
    setPoster(null);
    setDraftKey(key => key + 1);
    createId.current = null;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || busy) return;
    const fields = new FormData(event.currentTarget);
    if (poster instanceof File) fields.set("poster_file", poster);
    if (poster === "remove") fields.set("remove_poster", "yes");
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
      const response = await fetch("/admin/offers/save", { method: "POST", body: fields, credentials: "same-origin" });
      const result: OfferFeedback = response.status === 413
        ? { message: offerPosterLimitMessage }
        : await response.json();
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

  async function change(entry: AdminOffer, intent: "visibility" | "delete") {
    if (lock.current || busy) return;
    lock.current = true;
    setBusy(intent);
    setListFeedback(undefined);
    setDeleteFeedback(undefined);
    try {
      const result = await changeOffer({
        id: entry.id,
        updated_at: entry.updated_at,
        intent,
        is_active: !entry.is_active,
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
      if (result.success) router.refresh();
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
      <form method="post" className="admin-panel admin-product-entry" aria-labelledby="offer-entry-title"
        ref={form} tabIndex={-1} onSubmit={save}>
        <h2 id="offer-entry-title">{draft ? "Edit offer" : "Add offer"}</h2>
        <fieldset key={draftKey} className="admin-fields" disabled={Boolean(busy && busy !== "brand")}>
          <div className="admin-field" data-wide="true">
            <label htmlFor="offer-title">Offer title</label>
            <input id="offer-title" name="title" required maxLength={offerLimits.title} defaultValue={draft?.title} />
          </div>
          <div className="admin-field">
            <label htmlFor="offer-badge">Badge label (optional)</label>
            <input id="offer-badge" name="badge_text" maxLength={offerLimits.badge}
              placeholder="e.g. Festive Deal, 10% OFF" defaultValue={draft?.badge_text ?? ""} />
          </div>
          <ProductCombobox kind="brands" fieldName="brand_id" value={brand} recent={[]} onChange={setBrand}
            onCreating={creating => setBusy(creating ? "brand" : null)} disabled={Boolean(busy)} allowClear />
          <div className="admin-field" data-wide="true">
            <label htmlFor="offer-subtitle">Description (optional)</label>
            <textarea id="offer-subtitle" name="subtitle" maxLength={offerLimits.subtitle}
              defaultValue={draft?.subtitle ?? ""} />
          </div>
          <div className="admin-field">
            <label htmlFor="offer-starts-at">Start date &amp; time (IST, optional)</label>
            <input id="offer-starts-at" name="starts_at" type="datetime-local"
              defaultValue={utcToIstInput(draft?.starts_at)} />
          </div>
          <div className="admin-field">
            <label htmlFor="offer-ends-at">End date &amp; time (IST, optional)</label>
            <input id="offer-ends-at" name="ends_at" type="datetime-local"
              defaultValue={utcToIstInput(draft?.ends_at)} />
          </div>
          <OfferPosterField savedUrl={draft?.image_url} disabled={Boolean(busy)} uploading={busy === "save" && poster instanceof File}
            onChange={setPoster} onCompressing={pending => setBusy(pending ? "prepare" : null)} />
          <label className="admin-product-stock">
            <input type="checkbox" name="is_active" defaultChecked={draft?.is_active ?? true} /> Publish on storefront
          </label>
          <label className="admin-product-stock">
            <input type="checkbox" name="show_on_banner" defaultChecked={draft?.show_on_banner ?? true} /> Show on catalog banner
          </label>
        </fieldset>
        <div className="admin-taxonomy-actions">
          <button className="admin-button admin-button-primary" type="submit" disabled={Boolean(busy)}>
            {busy === "save" ? (poster instanceof File ? "Uploading and saving…" : "Saving…")
              : draft ? "Save changes" : "Add offer"}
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

      <OfferFilters key={filterKey} q={q} status={status} selectedBrand={selectedBrand}
        filtered={Boolean(filterKey)} disabled={Boolean(busy)} />

      <section className="admin-panel admin-taxonomy-list" aria-labelledby="offer-list-label">
        <div className="admin-taxonomy-list-heading">
          <h2 id="offer-list-label" ref={listHeading} tabIndex={-1}>Manage offers</h2>
          {total !== null && <span>{total} {total === 1 ? "offer" : "offers"}</span>}
        </div>
        <p role="status" className="admin-message admin-taxonomy-feedback" data-success={listFeedback?.success && !listFeedback.warning}>
          {listFeedback?.message}{listFeedback?.warning && ` ${listFeedback.warning}`}
        </p>
        {entries?.length ? <ul>
          {entries.map(entry => {
            const editing = draft?.id === entry.id;
            const derived = getOfferStatus(entry);
            return (
              <li key={entry.id} className="admin-taxonomy-row admin-offer-row">
                <div>
                  <div className="admin-product-identity">
                    {entry.image_url ? <OfferThumbnail key={entry.image_url} url={entry.image_url} /> : (
                      <div className="admin-product-thumbnail" aria-hidden="true"><Tags size={18} /></div>
                    )}
                    <div>
                      <h3>{entry.title}</h3>
                      <p>
                        {[entry.brand?.name, entry.badge_text, entry.show_on_banner ? "Banner" : null]
                          .filter(Boolean).join(" · ") || "Storewide offer"}
                      </p>
                    </div>
                  </div>
                  {entry.subtitle && <p className="admin-catalogue-description">{entry.subtitle}</p>}
                  <p className="admin-offer-dates">{scheduleSummary(entry.starts_at, entry.ends_at)}</p>
                </div>
                <p className="admin-offer-status" data-status={derived}>{statusLabels[derived]}</p>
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
                    disabled={Boolean(busy) || editing}
                    aria-label={`Delete ${entry.title}`} onClick={() => {
                      setDeleteFeedback(undefined);
                      setTarget(entry);
                    }}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul> : <p className="admin-taxonomy-empty">{entries
          ? "No offers on this page." : "Offers could not be loaded. Reload to try again."}</p>}
      </section>

      {target && <dialog ref={dialog} className="admin-taxonomy-dialog"
        aria-labelledby="offer-delete-title" aria-describedby="offer-delete-description"
        onCancel={event => { event.preventDefault(); if (!busy) setTarget(null); }}>
        <div className="admin-taxonomy-dialog-body">
          <h2 id="offer-delete-title">Delete offer</h2>
          <p id="offer-delete-description">Permanently delete <strong>{target.title}</strong>?</p>
          {deleteFeedback && <p role="status" className="admin-message">{deleteFeedback}</p>}
          <div className="admin-taxonomy-dialog-actions">
            <button ref={cancelDelete} className="admin-button" type="button" disabled={Boolean(busy)}
              onClick={() => setTarget(null)}>Cancel</button>
            <button className="admin-button admin-button-danger" type="button" disabled={Boolean(busy)}
              onClick={() => change(target, "delete")}>{busy === "delete" ? "Deleting…" : "Delete offer"}</button>
          </div>
        </div>
      </dialog>}
    </>
  );
}
