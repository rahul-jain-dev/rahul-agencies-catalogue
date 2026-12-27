"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Catalogue, Offer, PageResult, Product } from "@/lib/storefront/data";
import { emptyFilters, filterQuery, PAGE_SIZE, readFilters, searchTerm, type Filters } from "@/lib/storefront/query";

type Collections = { products: Product; catalogues: Catalogue; offers: Offer };

export function useBrowseResults<K extends keyof Collections>(
  collection: K,
  path: string,
  initialFilters: Filters,
  initialResults: PageResult<Collections[K]> | null,
) {
  const address = useSearchParams();
  const [filters, setFilters] = useState(initialFilters);
  const [draft, setDraft] = useState(initialFilters.q);
  const [results, setResults] = useState(initialResults);
  const [pending, setPending] = useState<"filter" | "more" | null>(null);
  const [failed, setFailed] = useState(!initialResults);
  const [currentPage, setCurrentPage] = useState(1);
  const currentFilters = useRef(initialFilters);
  const request = useRef<AbortController | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(async (next: Filters, page: number) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const append = page > 1;
    setPending(append ? "more" : "filter");
    setFailed(false);
    if (!append) setResults(null);
    const params = filterQuery(next);
    params.set("collection", collection);
    params.set("page", String(page));
    try {
      const response = await fetch(`/api/storefront?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error("Could not load results.");
      const result: PageResult<Collections[K]> = await response.json();
      if (controller.signal.aborted) return;
      setCurrentPage(page);
      setResults(previous => {
        if (!append || !previous) return result;
        const items = new Map(previous.items.map(item => [item.id, item]));
        for (const item of result.items) items.set(item.id, item);
        return { items: [...items.values()], total: result.total };
      });
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(null);
      }
    }
  }, [collection]);

  const apply = useCallback((next: Filters, updateUrl: boolean) => {
    clearTimeout(debounce.current);
    const query = filterQuery(next).toString();
    if (query === filterQuery(currentFilters.current).toString()) return;
    currentFilters.current = next;
    setCurrentPage(1);
    setFilters(next);
    if (updateUrl) window.history.pushState(null, "", query ? `${path}?${query}` : path);
    void load(next, 1);
  }, [load, path]);

  useEffect(() => {
    // Next updates the search params for both native history and Link navigation.
    const sync = window.setTimeout(() => {
      if (window.location.pathname !== path || address.toString() !== new URLSearchParams(window.location.search).toString()) return;
      const next = readFilters(Object.fromEntries(address), collection === "products");
      if (filterQuery(next).toString() === filterQuery(currentFilters.current).toString()) return;
      setDraft(next.q);
      apply(next, false);
    }, 0);
    return () => window.clearTimeout(sync);
  }, [address, apply, collection, path]);

  useEffect(() => () => {
    clearTimeout(debounce.current);
    request.current?.abort();
    request.current = null;
  }, []);

  function updateSearch(value: string) {
    setDraft(value);
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => apply({ ...currentFilters.current, q: searchTerm(value) }, true), 300);
  }

  function selectFilter(field: "brand" | "category", value: string) {
    apply({ ...currentFilters.current, [field]: value, q: searchTerm(draft) }, true);
  }

  function clearSearch() {
    setDraft("");
    apply({ ...currentFilters.current, q: "" }, true);
  }

  function reset() {
    setDraft("");
    apply(emptyFilters, true);
  }

  const remaining = results ? Math.max(0, results.total - currentPage * PAGE_SIZE) : 0;
  return {
    filters, draft, results, pending, failed, remaining, updateSearch, selectFilter, clearSearch, reset,
    submitSearch: () => apply({ ...currentFilters.current, q: searchTerm(draft) }, true),
    retry: () => void load(currentFilters.current, results ? currentPage + 1 : 1),
    loadMore: () => {
      if (!request.current && remaining) void load(currentFilters.current, currentPage + 1);
    },
  };
}
