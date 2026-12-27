import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { PAGE_SIZE } from "@/lib/storefront/query";
import { taxonomy, type TaxonomyKind, type TaxonomyRow, type TargetResults } from "./taxonomy";

const option = z.object({ id: z.uuid(), name: z.string() });
const count = z.number().int().nonnegative();
const category = option.extend({ product_count: count });
const brand = category.extend({ catalogue_count: count, offer_count: count });

function literalPattern(q: string) {
  return q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getTaxonomyPage(client: SupabaseClient, kind: TaxonomyKind, q: string, page: number):
  Promise<{ entries: TaxonomyRow[]; total: number | null } | null> {
  let query = client.rpc(taxonomy[kind].usage, {}, { count: "exact" });
  if (q) query = query.filter("name", "imatch", literalPattern(q));

  const start = (page - 1) * PAGE_SIZE;
  const { data, count: total, error, status } = await query.range(start, start + PAGE_SIZE - 1);
  if (status === 416 && page > 1) return { entries: [], total };
  if (error || total === null) return null;

  const result = (kind === "brands" ? brand.array() : category.array()).safeParse(data);
  return result.success ? { entries: result.data, total } : null;
}

export async function getTaxonomyTargets(client: SupabaseClient, kind: TaxonomyKind, id: string | null, q: string): Promise<TargetResults> {
  let query = client.from(kind).select("id,name");
  if (id) query = query.neq("id", id);
  if (q) query = query.filter("name", "imatch", literalPattern(q));
  const { data, error } = await query.order("name").order("id").limit(PAGE_SIZE + 1);
  const result = option.array().safeParse(data);
  if (error || !result.success) return null;
  return { options: result.data.slice(0, PAGE_SIZE), more: result.data.length > PAGE_SIZE };
}
