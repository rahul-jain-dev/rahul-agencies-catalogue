"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { changeProduct, saveProduct } from "@/actions/products";
import { productDiscount, productPricePattern, type EntryProduct } from "@/lib/admin/products";
import type { TaxonomyOption } from "@/lib/admin/taxonomy";
import { formatPrice } from "@/lib/storefront/format";
import { ProductCombobox } from "./product-combobox";
import { ProductFilters } from "./product-filters";
import { ProductList } from "./product-list";
import { ProductPhotoField, type ProductPhotoDraft } from "./product-photo-field";

function recentOptions(local: TaxonomyOption[], initial: TaxonomyOption[]) {
  return [...local, ...initial.filter(option => !local.some(item => item.id === option.id))].slice(0, 5);
}

export function ProductEntry({ entries, total, q, stock, filterKey, selectedBrand, selectedCategory, recentBrands, recentCategories }: {
  entries: EntryProduct[] | null;
  total?: number;
  q: string;
  stock: string;
  filterKey: string;
  selectedBrand: TaxonomyOption | null;
  selectedCategory: TaxonomyOption | null;
  recentBrands: TaxonomyOption[];
  recentCategories: TaxonomyOption[];
}) {
  const [draft, setDraft] = useState<{ product: EntryProduct; mode: "duplicate" | "edit" } | null>(null);
  const [brand, setBrand] = useState<TaxonomyOption | null>(null);
  const [category, setCategory] = useState<TaxonomyOption | null>(null);
  const [version, setVersion] = useState(0);
  const [mrp, setMrp] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [usedBrands, setUsedBrands] = useState<TaxonomyOption[]>([]);
  const [usedCategories, setUsedCategories] = useState<TaxonomyOption[]>([]);
  const [photo, setPhoto] = useState<ProductPhotoDraft>(null);
  const [busy, setBusy] = useState<"save" | "create" | "list" | "photo" | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; success?: boolean; warning?: string }>();
  const form = useRef<HTMLFormElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const createId = useRef<string | null>(null);
  const lock = useRef(false);
  const editing = draft?.mode === "edit";
  const priceFormat = new RegExp(`^${productPricePattern}$`);
  const validPrices = priceFormat.test(mrp) && priceFormat.test(sellingPrice);
  const invalidSellingPrice = validPrices && Number(sellingPrice) > Number(mrp);
  const discount = validPrices ? productDiscount(Number(mrp), Number(sellingPrice)) : null;
  const brands = recentOptions(usedBrands, recentBrands);
  const categories = recentOptions(usedCategories, recentCategories);

  useEffect(() => {
    if (version > 0) name.current?.focus();
  }, [version]);

  function newDraft(product: EntryProduct | null, mode: "duplicate" | "edit" = "duplicate", retain = false) {
    setDraft(product ? { product, mode } : null);
    setMrp(product ? String(product.mrp) : "");
    setSellingPrice(product ? String(product.selling_price) : "");
    setPhoto(null);
    if (!retain) {
      setBrand(product ? { id: product.brand_id, name: product.brand_name } : null);
      setCategory(product ? { id: product.category_id, name: product.category_name } : null);
    }
    createId.current = null;
    setVersion(value => value + 1);
  }

  function openDraft(product: EntryProduct, mode: "duplicate" | "edit") {
    newDraft(product, mode);
    setFeedback(undefined);
    form.current?.scrollIntoView({ block: "start" });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || busy) return;
    if (!brand || !category || invalidSellingPrice) {
      setFeedback({ message: invalidSellingPrice ? "Selling price must be at most the MRP." : "Select a brand and category before saving." });
      return;
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const fields = new FormData(event.currentTarget, submitter);
    if (photo === "remove") fields.set("remove_photo", "yes");
    else if (photo) fields.set("photo", photo, "product.webp");
    if (editing) {
      fields.set("id", draft.product.id);
      fields.set("updated_at", draft.product.updated_at);
    } else {
      createId.current ??= crypto.randomUUID();
      fields.set("id", createId.current);
    }
    lock.current = true;
    setBusy("save");
    setFeedback(undefined);
    try {
      const result = await saveProduct(fields);
      setFeedback(result);
      if (result.success) {
        setUsedBrands(previous => recentOptions([brand], previous));
        setUsedCategories(previous => recentOptions([category], previous));
        newDraft(null, "duplicate", fields.get("after") === "another");
      }
    } catch {
      setFeedback({ message: "The save could not be confirmed. Check the product list before retrying." });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  async function updateList(product: EntryProduct, intent: "stock" | "delete") {
    if (lock.current || busy) return;
    lock.current = true;
    setBusy("list");
    try {
      const version = { id: product.id, updated_at: product.updated_at };
      return await changeProduct(intent === "delete"
        ? { ...version, intent }
        : { ...version, intent, in_stock: !product.in_stock });
    } catch {
      return { message: "The change could not be confirmed. Check the product list before retrying." };
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  return (
    <>
      <form method="post" className="admin-panel admin-product-entry" aria-labelledby="product-entry-title" ref={form} tabIndex={-1} onSubmit={save}>
        <h2 id="product-entry-title">{editing ? "Edit product" : draft ? "Duplicate product draft" : "Add product"}</h2>
        {draft?.mode === "duplicate" && draft.product.image_path && <p>Product photos aren’t copied to duplicate drafts.</p>}
        <fieldset key={version} className="admin-fields" disabled={busy === "save" || busy === "list"}>
          <ProductPhotoField savedUrl={editing ? draft.product.image_url : null}
            disabled={Boolean(busy)} uploading={busy === "save" && Boolean(photo && photo !== "remove")}
            onChange={setPhoto} onCompressing={pending => setBusy(pending ? "photo" : null)} />
          <div className="admin-field" data-wide="true">
            <label htmlFor="product-name">Product name</label>
            <input id="product-name" name="name" ref={name} required maxLength={200} defaultValue={draft?.product.name} />
          </div>
          <ProductCombobox kind="brands" fieldName="brand_id" value={brand} recent={brands} onChange={setBrand}
            onCreating={creating => setBusy(creating ? "create" : null)} disabled={Boolean(busy)} />
          <ProductCombobox kind="categories" fieldName="category_id" value={category} recent={categories} onChange={setCategory}
            onCreating={creating => setBusy(creating ? "create" : null)} disabled={Boolean(busy)} />
          <div className="admin-field">
            <label htmlFor="product-mrp">MRP (₹)</label>
            <input id="product-mrp" name="mrp" inputMode="decimal" pattern={productPricePattern} required
              value={mrp} onChange={event => setMrp(event.target.value)} />
          </div>
          <div className="admin-field">
            <label htmlFor="product-selling-price">Selling price (₹)</label>
            <input id="product-selling-price" name="selling_price" inputMode="decimal" pattern={productPricePattern} required
              aria-describedby="product-discount" aria-invalid={invalidSellingPrice || undefined}
              value={sellingPrice} onChange={event => setSellingPrice(event.target.value)} />
            <p id="product-discount" role="status" className={invalidSellingPrice ? "admin-field-error" : "admin-product-discount"}>
              {invalidSellingPrice ? "Selling price must be at most the MRP." : discount
                ? `${formatPrice(discount.savings)} savings${discount.percent ? ` · ${discount.percent}% off` : ""}` : ""}
            </p>
          </div>
          <label className="admin-product-stock"><input type="checkbox" name="in_stock" defaultChecked={draft?.product.in_stock ?? true} /> In stock</label>
        </fieldset>
        <div className="admin-taxonomy-actions">
          <button type="submit" className="admin-button admin-button-primary" disabled={Boolean(busy)}>{busy === "save" ? "Saving…" : editing ? "Save changes" : "Save product"}</button>
          {!editing && <button type="submit" name="after" value="another" className="admin-button" disabled={Boolean(busy)}>Save &amp; Add Another</button>}
          <button type="button" className="admin-button" disabled={Boolean(busy)} onClick={() => {
            newDraft(null);
            setFeedback(undefined);
          }}>{editing ? "Cancel edit" : "Clear draft"}</button>
        </div>
        <p role="status" className="admin-message admin-taxonomy-feedback" data-success={feedback?.success && !feedback.warning}>
          {feedback?.message}{feedback?.warning && ` ${feedback.warning}`}
        </p>
      </form>
      <ProductFilters key={filterKey} q={q} stock={stock} selectedBrand={selectedBrand} selectedCategory={selectedCategory}
        recentBrands={brands} recentCategories={categories} filtered={Boolean(filterKey)} disabled={Boolean(busy)} />
      <ProductList entries={entries} total={total} busy={Boolean(busy)} editingId={editing ? draft.product.id : undefined}
        onOpen={openDraft} onChange={updateList} />
    </>
  );
}
