import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

async function countRows(query: PromiseLike<{ count: number | null; error: unknown }>) {
  try {
    const { count, error } = await query;
    return error ? null : count;
  } catch {
    return null;
  }
}

export async function getOverviewCounts(client: SupabaseClient) {
  const exact = { count: "exact", head: true } as const;
  const now = new Date().toISOString();
  const [products, inStock, outOfStock, catalogues, activeOffers, categories, brands] = await Promise.all([
    countRows(client.from("products").select("id", exact)),
    countRows(client.from("products").select("id", exact).eq("in_stock", true)),
    countRows(client.from("products").select("id", exact).eq("in_stock", false)),
    countRows(client.from("company_catalogues").select("id", exact)),
    countRows(client.from("offers").select("id", exact).eq("is_active", true)
      .or(`starts_at.is.null,starts_at.lte.${now}`)
      .or(`ends_at.is.null,ends_at.gte.${now}`)),
    countRows(client.from("categories").select("id", exact)),
    countRows(client.from("brands").select("id", exact)),
  ]);
  return { products, inStock, outOfStock, catalogues, activeOffers, categories, brands };
}
