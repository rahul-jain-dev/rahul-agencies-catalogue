"use client";

import { useState } from "react";
import Form from "next/form";
import Link from "next/link";
import type { TaxonomyOption } from "@/lib/admin/taxonomy";
import { SEARCH_LIMIT } from "@/lib/storefront/query";
import { ProductCombobox } from "./product-combobox";

export function ProductFilters({ q, stock, selectedBrand, selectedCategory, recentBrands, recentCategories, filtered, disabled }: {
  q: string;
  stock: string;
  selectedBrand: TaxonomyOption | null;
  selectedCategory: TaxonomyOption | null;
  recentBrands: TaxonomyOption[];
  recentCategories: TaxonomyOption[];
  filtered: boolean;
  disabled: boolean;
}) {
  const [brand, setBrand] = useState(selectedBrand);
  const [category, setCategory] = useState(selectedCategory);

  return (
    <Form action="/admin/products" prefetch={false} role="search" aria-label="Filter products">
      <fieldset className="admin-product-search admin-taxonomy-form-row" disabled={disabled}>
        <div className="admin-field">
          <label htmlFor="product-search">Search products</label>
          <input id="product-search" name="q" type="search" defaultValue={q} maxLength={SEARCH_LIMIT} placeholder="Product or brand" />
        </div>
        <ProductCombobox kind="brands" fieldName="brand" value={brand} recent={recentBrands} onChange={setBrand} disabled={disabled} />
        <ProductCombobox kind="categories" fieldName="category" value={category} recent={recentCategories} onChange={setCategory} disabled={disabled} />
        <div className="admin-field">
          <label htmlFor="product-filter-stock">Stock</label>
          <select id="product-filter-stock" name="stock" defaultValue={stock}>
            <option value="">All stock statuses</option>
            <option value="in">In stock</option>
            <option value="out">Out of stock</option>
          </select>
        </div>
        <div className="admin-taxonomy-actions">
          <button type="submit" className="admin-button">Apply filters</button>
          {filtered && !disabled && <Link className="admin-button" prefetch={false} href="/admin/products">Clear filters</Link>}
        </div>
      </fieldset>
    </Form>
  );
}
