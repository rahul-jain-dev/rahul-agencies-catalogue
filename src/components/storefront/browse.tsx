"use client";

import { ArrowDown, SlidersHorizontal, X } from "lucide-react";
import type { Catalogue, FilterOption, Offer, PageResult, Product } from "@/lib/storefront/data";
import type { Filters } from "@/lib/storefront/query";
import { useBrowseResults } from "./browse-results";
import { BrowseSearch, FilterPicker, FilterPills } from "./browse-controls";
import { CatalogueCard } from "./catalogue-card";
import { CardSkeletons, EmptyState, ErrorState } from "./feedback";
import { OfferCard } from "./offer-card";
import { ProductCard } from "./product-card";

type BrowseProps = {
  initialFilters: Filters;
  brands: FilterOption[];
  filterOptionsFailed: boolean;
} & (
  { collection: "products"; initialResults: PageResult<Product> | null; categories: FilterOption[] } |
  { collection: "catalogues"; initialResults: PageResult<Catalogue> | null } |
  { collection: "offers"; initialResults: PageResult<Offer> | null }
);

export function Browse(props: BrowseProps) {
  const products = props.collection === "products";
  const offers = props.collection === "offers";
  const searchId = products ? "catalog-search" : offers ? "offer-search" : "catalogue-search";
  const path = products ? "/" : offers ? "/offers" : "/catalogues";
  const browse = useBrowseResults(props.collection, path, props.initialFilters, props.initialResults);
  const { filters, draft, results, pending, failed, remaining } = browse;
  const filtered = Boolean(filters.q || filters.brand || filters.category);
  const label = products ? "product" : offers ? "offer" : "catalogue";
  const resultLabel = results ? `${results.total.toLocaleString("en-IN")} ${label}${results.total === 1 ? "" : "s"}` : "";

  return (
    <section className={products ? "store-browse-products" : undefined}
      aria-label={products ? "Browse products" : offers ? "Browse offers" : "Browse company catalogues"}>
      <div className={`store-browse-controls${products ? " store-browse-sticky" : ""}`}>
        {products && <h2 className="store-sidebar-title"><SlidersHorizontal size={18} aria-hidden="true" /> Filters</h2>}
        <form className="store-filter-row" role="search" aria-label={products ? "Search products" : offers ? "Search offers" : "Search company catalogues"}
          onSubmit={event => { event.preventDefault(); browse.submitSearch(); }}>
          <BrowseSearch id={searchId} label={products ? "Search products or brands" : offers ? "Search offers or brands" : "Search catalogues or brands"}
            value={draft} onChange={browse.updateSearch} onClear={browse.clearSearch} />
          {(props.brands.length > 0 || filters.brand) && <FilterPicker label="Brand" options={props.brands} value={filters.brand}
            onChange={value => browse.selectFilter("brand", value)} />}
          {props.collection === "products" && (props.categories.length > 0 || filters.category) &&
            <FilterPicker label="Category" options={props.categories} value={filters.category}
              onChange={value => browse.selectFilter("category", value)} />}
          {(filtered || draft) && <button type="button" className="store-button store-clear" onClick={browse.reset}>
            <X size={15} aria-hidden="true" /> Clear filters
          </button>}
        </form>
      </div>

      <div className="store-browse-results">
        {props.collection === "products" ?
          <FilterPills label="Categories" all="All categories" options={props.categories} value={filters.category}
            onChange={value => browse.selectFilter("category", value)} /> :
          <FilterPills label={offers ? "Offer brands" : "Catalogue brands"} all="All brands" options={props.brands} value={filters.brand}
            onChange={value => browse.selectFilter("brand", value)} />}

        {props.filterOptionsFailed && <ErrorState message="Filters are temporarily unavailable."
          action={<button type="button" className="store-button" onClick={() => window.location.reload()}>Retry filters</button>} />}

        <div className="store-results-heading" aria-live="polite" aria-atomic="true">
          <h2>{products ? "Products" : offers ? "Offers" : "Catalogues"}</h2>
          <span>{pending === "filter" ? "Searching…" : resultLabel}</span>
        </div>

        <div aria-busy={Boolean(pending)}>
          {pending === "filter" && <CardSkeletons documents={!products} />}
          {results && results.items.length > 0 && <ul className={products ? "store-product-grid" : "store-document-grid"}>
            {results.items.map(item => (
              <li key={item.id}>
                {"file_type" in item
                  ? <CatalogueCard catalogue={item} />
                  : "starts_at" in item
                    ? <OfferCard offer={item} />
                    : <ProductCard product={item} />}
              </li>
            ))}
          </ul>}
          {results && !results.items.length && <EmptyState
            title={filtered ? `No matching ${label}s` : `No ${label}s available`}
            action={filtered && <button type="button" className="store-button" onClick={browse.reset}>Clear filters</button>}>
            {filtered ? "Try another search or clear your filters." :
              products ? "The product catalog is currently empty."
                : offers ? "Check back soon for new store offers."
                  : "There are no company catalogues to view right now."}
          </EmptyState>}
          {failed && <ErrorState message={results ? `More ${label}s could not be loaded.` : `The ${label}s could not be loaded.`}
            action={<button type="button" className="store-button" onClick={browse.retry}>Try again</button>} />}
          {remaining > 0 && !failed && <div className="store-load-more">
            <button type="button" className="store-button" onClick={browse.loadMore} disabled={Boolean(pending)}>
              {pending === "more" ? "Loading…" : `Load more (${remaining.toLocaleString("en-IN")} remaining)`}
              <ArrowDown size={16} aria-hidden="true" />
            </button>
          </div>}
        </div>
      </div>
    </section>
  );
}
