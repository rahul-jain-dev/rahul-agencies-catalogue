"use client";

import { useEffect, useRef, useState } from "react";
import { Package } from "lucide-react";
import { productDiscount, type EntryProduct } from "@/lib/admin/products";
import { formatPrice, safeHttps } from "@/lib/storefront/format";
import { MediaImage } from "@/components/storefront/media";

type Feedback = { message: string; success?: boolean; warning?: string };

export function ProductList({ entries, total, busy, editingId, onOpen, onChange }: {
  entries: EntryProduct[] | null;
  total?: number;
  busy: boolean;
  editingId?: string;
  onOpen: (product: EntryProduct, mode: "duplicate" | "edit") => void;
  onChange: (product: EntryProduct, intent: "stock" | "delete") => Promise<Feedback | undefined>;
}) {
  const [target, setTarget] = useState<EntryProduct | null>(null);
  const [feedback, setFeedback] = useState<Feedback>();
  const [deleteFeedback, setDeleteFeedback] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!target || !element) return;
    element.showModal();
    cancel.current?.focus();
    return () => element.close();
  }, [target]);

  async function apply(product: EntryProduct, intent: "stock" | "delete") {
    setFeedback(undefined);
    setDeleteFeedback(undefined);
    const result = await onChange(product, intent);
    if (!result) return;
    if (intent === "delete" && !result.success) {
      setDeleteFeedback(result.message);
      return;
    }
    if (intent === "delete") {
      dialog.current?.close();
      setTarget(null);
    }
    heading.current?.focus();
    setFeedback(result);
  }

  return (
    <section className="admin-panel admin-section" aria-labelledby="products-list-heading">
      <h2 id="products-list-heading" tabIndex={-1} ref={heading}>Existing products</h2>
      {total !== undefined && <p>{total} {total === 1 ? "matching product" : "matching products"}</p>}
      <p role="status" className="admin-message" data-success={feedback?.success && !feedback.warning}>
        {feedback?.message}{feedback?.warning && ` ${feedback.warning}`}
      </p>
      {entries?.length ? <ul className="admin-taxonomy-rows">
        {entries.map(product => {
          const discount = productDiscount(product.mrp, product.selling_price);
          return (
            <li key={product.id} className="admin-taxonomy-row admin-product-row">
              <div className="admin-product-identity">
                <div className="admin-product-thumbnail">
                  {safeHttps(product.image_url) ? <MediaImage url={product.image_url} alt="" sizes="52px" />
                    : <Package size={22} aria-hidden="true" />}
                </div>
                <div><h3>{product.name}</h3><p>{product.brand_name} · {product.category_name}</p></div>
              </div>
              <div>
                <p><strong>{formatPrice(product.selling_price)}</strong>{discount && <> · MRP <s>{formatPrice(product.mrp)}</s></>}</p>
                <p className="admin-product-availability" data-in-stock={product.in_stock}>{product.in_stock ? "In stock" : "Out of stock"}</p>
              </div>
              <div className="admin-product-row-actions">
                <button className="admin-button" type="button" disabled={busy} onClick={() => onOpen(product, "edit")}
                  aria-label={`Edit ${product.name}`}>Edit</button>
                <button className="admin-button" type="button" disabled={busy} onClick={() => onOpen(product, "duplicate")}
                  aria-label={`Duplicate product ${product.name}`}>Duplicate Product</button>
                <button className="admin-button" type="button" disabled={busy || editingId === product.id}
                  onClick={() => apply(product, "stock")} aria-label={`Mark ${product.name} ${product.in_stock ? "out of stock" : "in stock"}`}>
                  {product.in_stock ? "Mark out of stock" : "Mark in stock"}
                </button>
                <button className="admin-button admin-button-danger" type="button"
                  disabled={busy || editingId === product.id} onClick={() => {
                    setDeleteFeedback(undefined);
                    setTarget(product);
                  }} aria-label={`Delete ${product.name}`}>Delete</button>
              </div>
            </li>
          );
        })}
      </ul> : <p>{entries ? "No products on this page." : "Products could not be loaded. Reload to try again."}</p>}
      {target && <dialog ref={dialog} className="admin-taxonomy-dialog" aria-labelledby="product-delete-title" aria-describedby="product-delete-description"
        onCancel={event => { event.preventDefault(); if (!busy) setTarget(null); }}>
        <div className="admin-taxonomy-dialog-body">
          <h2 id="product-delete-title">Delete product</h2>
          <p id="product-delete-description">Permanently delete <strong>{target.name}</strong>?</p>
          <p role="status" className="admin-message">{deleteFeedback}</p>
          <div className="admin-taxonomy-dialog-actions">
            <button ref={cancel} className="admin-button" type="button" disabled={busy} onClick={() => setTarget(null)}>Cancel</button>
            <button className="admin-button admin-button-danger" type="button" disabled={busy}
              onClick={() => apply(target, "delete")}>{busy ? "Deleting…" : "Delete product"}</button>
          </div>
        </div>
      </dialog>}
    </section>
  );
}
