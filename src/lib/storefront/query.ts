import { z } from "zod";

export const PAGE_SIZE = 24;
export const SEARCH_LIMIT = 120;
export type SearchParams = Record<string, string | string[] | undefined>;

export type Filters = { q: string; brand: string; category: string };
export const emptyFilters: Filters = { q: "", brand: "", category: "" };

export function searchTerm(value: string, limit = SEARCH_LIMIT) {
  return value.replace(/\p{Cc}/gu, " ").trim().slice(0, limit).replace(/[\uD800-\uDFFF]/gu, "");
}

function first(value: SearchParams[string]) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function readFilters(params: SearchParams, products: boolean): Filters {
  const id = (value: string) => {
    const parsed = z.uuid().safeParse(value);
    return parsed.success ? parsed.data.toLowerCase() : "";
  };
  return {
    q: searchTerm(first(params.q)),
    brand: id(first(params.brand)),
    category: products ? id(first(params.category)) : "",
  };
}

export function readPage(value: SearchParams[string]) {
  const page = first(value);
  const number = Number(page);
  return /^\d{1,9}$/.test(page) && number >= 1 ? number : 1;
}

export function filterQuery(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.brand) params.set("brand", filters.brand);
  if (filters.category) params.set("category", filters.category);
  return params;
}

export function catalogueSearch(term: string) {
  // Escape PostgreSQL regex syntax, then quote the title pattern for PostgREST.
  const pattern = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const quoted = pattern.replace(/["\\]/g, "\\$&");
  return { pattern, expression: `title.imatch."${quoted}",matching_brand.not.is.null` };
}
