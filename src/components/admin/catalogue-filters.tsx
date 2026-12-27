"use client";

import Form from "next/form";
import Link from "next/link";
import { useState } from "react";
import type { TaxonomyOption } from "@/lib/admin/taxonomy";
import { SEARCH_LIMIT } from "@/lib/storefront/query";
import { ProductCombobox } from "./product-combobox";

export function CatalogueFilters({ q, selectedBrand, filtered, disabled }: {
  q: string;
  selectedBrand: TaxonomyOption | null;
  filtered: boolean;
  disabled: boolean;
}) {
  const [brand, setBrand] = useState(selectedBrand);

  return (
    <Form action="/admin/catalogues" prefetch={false} role="search" aria-label="Filter catalogues">
      <fieldset className="admin-product-search admin-taxonomy-form-row" disabled={disabled}>
        <div className="admin-field">
          <label htmlFor="catalogue-search">Search catalogues</label>
          <input id="catalogue-search" name="q" type="search" defaultValue={q} maxLength={SEARCH_LIMIT} placeholder="Title or brand" />
        </div>
        <ProductCombobox kind="brands" fieldName="brand" value={brand} recent={[]} onChange={setBrand} disabled={disabled} />
        <div className="admin-taxonomy-actions">
          <button type="submit" className="admin-button">Apply filters</button>
          {filtered && !disabled && <Link className="admin-button" prefetch={false} href="/admin/catalogues">Clear filters</Link>}
        </div>
      </fieldset>
    </Form>
  );
}
