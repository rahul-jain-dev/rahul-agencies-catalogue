import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { adminCatalogue } from "@/lib/admin/catalogues";
import { catalogueSearch, PAGE_SIZE, type Filters } from "@/lib/storefront/query";

export async function getAdminCatalogues(client: SupabaseClient, { q, brand }: Filters, page: number) {
  const table = client.from("company_catalogues");
  const search = q ? catalogueSearch(q) : null;
  const start = (page - 1) * PAGE_SIZE;

  function filteredQuery(head = false) {
    let query = table.select("id,brand:brands(id,name),title,description,updated_at,is_active,file_type,file_url,cover_url,matching_brand:brands()", { count: "exact", head });
    if (brand) query = query.eq("brand_id", brand);
    if (search) query = query.filter("matching_brand.name", "imatch", search.pattern).or(search.expression);
    return query;
  }

  const response = await filteredQuery().order("updated_at", { ascending: false }).order("id", { ascending: false })
    .range(start, start + PAGE_SIZE - 1);
  if (response.status === 416) {
    // The client only parses Content-Range counts on successful responses.
    const count = await filteredQuery(true);
    if (!count.error && count.count !== null && start >= count.count) return { entries: [], total: count.count };
  }
  if (response.error || response.count === null) return null;
  const parsed = adminCatalogue.array().max(PAGE_SIZE).safeParse(response.data);
  return parsed.success ? { entries: parsed.data, total: response.count } : null;
}
