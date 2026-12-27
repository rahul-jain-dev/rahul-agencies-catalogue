"use client";

import Form from "next/form";
import Link from "next/link";
import { useState } from "react";
import type { OfferFilterStatus } from "@/lib/admin/offers";
import type { TaxonomyOption } from "@/lib/admin/taxonomy";
import { SEARCH_LIMIT } from "@/lib/storefront/query";
import { ProductCombobox } from "./product-combobox";

export function OfferFilters({ q, status, selectedBrand, filtered, disabled }: {
  q: string;
  status: OfferFilterStatus;
  selectedBrand: TaxonomyOption | null;
  filtered: boolean;
  disabled: boolean;
}) {
  const [brand, setBrand] = useState(selectedBrand);

  return (
    <Form action="/admin/offers" prefetch={false} role="search" aria-label="Filter offers">
      <fieldset className="admin-product-search admin-taxonomy-form-row" disabled={disabled}>
        <div className="admin-field">
          <label htmlFor="offer-search">Search offers</label>
          <input id="offer-search" name="q" type="search" defaultValue={q} maxLength={SEARCH_LIMIT} placeholder="Offer title" />
        </div>
        <div className="admin-field">
          <label htmlFor="offer-status-filter">Status</label>
          <select id="offer-status-filter" name="status" defaultValue={status}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="scheduled">Scheduled</option>
            <option value="expired">Expired</option>
            <option value="hidden">Hidden</option>
          </select>
        </div>
        <ProductCombobox kind="brands" fieldName="brand" value={brand} recent={[]} onChange={setBrand} disabled={disabled} allowClear />
        <div className="admin-taxonomy-actions">
          <button type="submit" className="admin-button">Apply filters</button>
          {filtered && !disabled && <Link className="admin-button" prefetch={false} href="/admin/offers">Clear filters</Link>}
        </div>
      </fieldset>
    </Form>
  );
}
