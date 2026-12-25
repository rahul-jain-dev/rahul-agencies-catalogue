import type { SupabaseClient } from "@supabase/supabase-js";
import { Shapes, Tag } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { AdminHeading } from "@/components/admin/admin-heading";
import { getTaxonomyPage } from "@/lib/admin/taxonomy-data";
import { taxonomy, type TaxonomyKind } from "@/lib/admin/taxonomy";
import { PAGE_SIZE, SEARCH_LIMIT, readFilters, readPage, type SearchParams } from "@/lib/storefront/query";
import { TaxonomyAddForm } from "./taxonomy-add-form";
import { TaxonomyList } from "./taxonomy-list";

function pageHref(kind: TaxonomyKind, q: string, page: number) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  return `${taxonomy[kind].href}${params.size ? `?${params}` : ""}`;
}

async function TaxonomyResults({ client, kind, q, page }: { client: SupabaseClient; kind: TaxonomyKind; q: string; page: number }) {
  const data = await getTaxonomyPage(client, kind, q, page);
  const label = taxonomy[kind].title.toLowerCase();
  if (!data) return (
    <div className="admin-panel admin-taxonomy-load-error">
      <p role="status">The {label} list could not be loaded.</p>
      <a className="admin-button" href={pageHref(kind, q, page)}>Retry</a>
    </div>
  );

  const pages = data.total === null ? 0 : Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  return (
    <>
      <TaxonomyList kind={kind} entries={data.entries} total={data.total} search={q} />
      {(pages > 1 || page > pages) && (
        <nav className="admin-taxonomy-pager" aria-label={`${taxonomy[kind].title} pages`}>
          {page > pages ? <Link className="admin-button" href={pageHref(kind, q, pages || 1)} prefetch={false}>Back to available results</Link>
            : <>
              {page > 1 && <Link className="admin-button" href={pageHref(kind, q, page - 1)} prefetch={false}>Previous</Link>}
              <span>Page {page} of {pages}</span>
              {page < pages && <Link className="admin-button" href={pageHref(kind, q, page + 1)} prefetch={false}>Next</Link>}
            </>}
        </nav>
      )}
    </>
  );
}

export function TaxonomyManager({ client, kind, params }: { client: SupabaseClient; kind: TaxonomyKind; params: SearchParams }) {
  const config = taxonomy[kind];
  const { q } = readFilters(params, false);
  const page = readPage(params.page);
  const label = config.title.toLowerCase();

  return (
    <>
      <AdminHeading title={config.title} icon={kind === "brands" ? Tag : Shapes} />
      <div className="admin-taxonomy-toolbar">
        <TaxonomyAddForm kind={kind} />
        <Form key={q} action={config.href} prefetch={false} role="search" className="admin-panel admin-taxonomy-form-row">
          <div className="admin-field">
            <label htmlFor="taxonomy-search">Search {label}</label>
            <input id="taxonomy-search" name="q" type="search" defaultValue={q} maxLength={SEARCH_LIMIT} />
          </div>
          <button className="admin-button" type="submit">Search</button>
          {q && <Link className="admin-button" href={config.href} prefetch={false}>Clear</Link>}
        </Form>
      </div>
      <Suspense key={`${kind}:${page}:${q}`} fallback={<p className="admin-panel" role="status" aria-busy="true">Loading {label}…</p>}>
        <TaxonomyResults client={client} kind={kind} q={q} page={page} />
      </Suspense>
    </>
  );
}
