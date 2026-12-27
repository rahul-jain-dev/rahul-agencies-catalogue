import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { adminOffer, type OfferFilters } from "@/lib/admin/offers";
import { PAGE_SIZE } from "@/lib/storefront/query";

function titlePattern(term: string) {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getAdminOffers(client: SupabaseClient, { q, status, brand }: OfferFilters, page: number, now = new Date()) {
  const table = client.from("offers");
  const start = (page - 1) * PAGE_SIZE;
  const nowIso = now.toISOString();

  function filteredQuery(head = false) {
    let query = table.select(
      "id,brand:brands(id,name),title,subtitle,badge_text,image_url,starts_at,ends_at,is_active,show_on_banner,updated_at",
      { count: "exact", head },
    );
    if (brand) query = query.eq("brand_id", brand);
    if (q) query = query.filter("title", "imatch", titlePattern(q));
    if (status === "hidden") {
      query = query.eq("is_active", false);
    } else if (status === "scheduled") {
      query = query.eq("is_active", true).gt("starts_at", nowIso);
    } else if (status === "expired") {
      query = query.eq("is_active", true).or(`starts_at.is.null,starts_at.lte.${nowIso}`).lt("ends_at", nowIso);
    } else if (status === "active") {
      query = query.eq("is_active", true).or(`starts_at.is.null,starts_at.lte.${nowIso}`).or(`ends_at.is.null,ends_at.gte.${nowIso}`);
    }
    return query;
  }

  const response = await filteredQuery()
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + PAGE_SIZE - 1);

  if (response.status === 416) {
    const count = await filteredQuery(true);
    if (!count.error && count.count !== null && start >= count.count) return { entries: [], total: count.count };
  }
  if (response.error || response.count === null) return null;
  const parsed = adminOffer.array().max(PAGE_SIZE).safeParse(response.data);
  return parsed.success ? { entries: parsed.data, total: response.count } : null;
}
