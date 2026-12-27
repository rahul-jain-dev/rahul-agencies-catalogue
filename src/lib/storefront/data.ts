import "server-only";

import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import { z } from "zod";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { safeHttps } from "./format";
import { catalogueSearch, PAGE_SIZE, type Filters } from "./query";

const option = z.object({ id: z.uuid(), name: z.string() });
const product = z.object({
  id: z.uuid(), name: z.string(), brand_name: z.string(), category_name: z.string(),
  mrp: z.number().nonnegative(), selling_price: z.number().nonnegative(),
  image_url: z.string().nullable(), in_stock: z.boolean(),
});
const catalogue = z.object({
  id: z.uuid(), brand_id: z.uuid(), brand: z.object({ name: z.string() }),
  title: z.string(), description: z.string().nullable(), updated_at: z.iso.datetime({ offset: true }),
  file_type: z.enum(["pdf", "image", "link"]), file_url: z.string(), cover_url: z.string().nullable(),
});
const offer = z.object({
  id: z.uuid(), brand_id: z.uuid().nullable(), brand: z.object({ name: z.string() }).nullable(), title: z.string(),
  subtitle: z.string().nullable(), badge_text: z.string().nullable(), image_url: z.string().nullable(),
  starts_at: z.iso.datetime({ offset: true }).nullable(), ends_at: z.iso.datetime({ offset: true }).nullable(),
});
const settings = z.object({
  store_name: z.string(), logo_url: z.string().nullable(), about_description: z.string().nullable(),
  phone: z.string().nullable(), address: z.string().nullable(), maps_url: z.string().nullable(),
  opening_hours: z.string().nullable(), website_title: z.string().nullable(), website_description: z.string().nullable(),
});

export type FilterOption = z.infer<typeof option>;
export type Product = z.infer<typeof product>;
export type Catalogue = z.infer<typeof catalogue> & { embeddable?: boolean };
export type Offer = z.infer<typeof offer>;
export type StoreSettings = z.infer<typeof settings>;
export type PageResult<T> = { items: T[]; total: number };

function publicClient() {
  const config = getSupabaseConfig();
  if (!config || !/^sb_publishable_[\w-]+$/.test(config.key)) {
    throw new Error("Public storefront data is unavailable.");
  }
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: init?.signal ?? AbortSignal.timeout(8000) }) },
  });
}

function read<T>(response: { data: unknown; error: unknown }, schema: z.ZodType<T>, resource: string) {
  const result = schema.safeParse(response.data);
  if (response.error || !result.success) throw new Error(`Could not load ${resource}.`);
  return result.data;
}

export const getStoreSettings = cache(async () => {
  const response = await publicClient().from("store_settings")
    .select("store_name,logo_url,about_description,phone,address,maps_url,opening_hours,website_title,website_description")
    .maybeSingle();
  return read(response, settings.nullable(), "store details");
});

export async function getProductFilters() {
  const client = publicClient();
  const [brands, categories] = await Promise.all([
    client.rpc("get_distinct_brands"), client.rpc("get_distinct_categories"),
  ]);
  return {
    brands: read(brands, option.array(), "product brands"),
    categories: read(categories, option.array(), "product categories"),
  };
}

export async function getProductCount() {
  const result = await publicClient().from("products").select("id", { count: "exact", head: true });
  if (result.error || result.count === null) throw new Error("Could not count products.");
  return result.count;
}

export async function getProducts(filters: Filters, page: number): Promise<PageResult<Product>> {
  const response = await publicClient().rpc("search_products", {
    p_search: filters.q || null, p_brand_id: filters.brand || null,
    p_category_id: filters.category || null, p_page: page,
  }).single();
  const row = read(response, z.object({ total_count: z.number().int().nonnegative(), items: product.array().max(PAGE_SIZE) }), "products");
  return { items: row.items, total: row.total_count };
}

export async function getCatalogueBrands() {
  const response = await publicClient().from("brands").select("id,name,company_catalogues!inner()")
    .eq("company_catalogues.is_active", true).order("name").order("id");
  return read(response, option.array(), "catalogue brands");
}

const managedPdfPath = /\/catalogues\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.pdf$/;

export function isManagedPdfUrl(value: string, publicBaseUrl = process.env.R2_PUBLIC_BASE_URL) {
  const safe = safeHttps(value);
  if (!safe) return false;
  const parsed = new URL(safe);
  if (parsed.search || parsed.hash || !managedPdfPath.test(parsed.pathname)) return false;
  const base = publicBaseUrl?.trim();
  if (!base) return false;
  try {
    const expected = new URL(base);
    if (expected.protocol !== "https:" || expected.username || expected.password || expected.search || expected.hash) {
      return false;
    }
    const key = parsed.pathname.slice(parsed.pathname.indexOf("catalogues/"));
    return new URL(`${expected.pathname.replace(/\/+$/, "")}/${key}`, expected).href === parsed.href;
  } catch {
    return false;
  }
}

export async function getCatalogues(filters: Filters, page: number): Promise<PageResult<Catalogue>> {
  let query = publicClient().from("company_catalogues")
    .select("id,brand_id,brand:brands(name),title,description,updated_at,file_type,file_url,cover_url,matching_brand:brands()", { count: "exact" })
    .eq("is_active", true);
  if (filters.brand) query = query.eq("brand_id", filters.brand);
  if (filters.q) {
    const { pattern, expression } = catalogueSearch(filters.q);
    query = query.filter("matching_brand.name", "imatch", pattern)
      .or(expression);
  }
  const start = (page - 1) * PAGE_SIZE;
  const response = await query.order("updated_at", { ascending: false }).order("id", { ascending: false })
    .range(start, start + PAGE_SIZE - 1);
  if (response.status === 416) return { items: [], total: response.count ?? 0 };
  const items = read(response, catalogue.array(), "company catalogues").map(item => ({
    ...item,
    embeddable: item.file_type === "pdf" ? isManagedPdfUrl(item.file_url) : undefined,
  }));
  return { items, total: response.count ?? 0 };
}

export async function getOfferBrands(now = new Date()) {
  const nowIso = now.toISOString();
  const response = await publicClient().from("brands").select("id,name,offers!inner()")
    .eq("offers.is_active", true)
    .or(`starts_at.is.null,starts_at.lte.${nowIso}`, { referencedTable: "offers" })
    .or(`ends_at.is.null,ends_at.gte.${nowIso}`, { referencedTable: "offers" })
    .order("name").order("id");
  return read(response, option.array(), "offer brands");
}

export async function getOffers(
  filtersOrPage: Filters | number,
  pageOrBanner: number | boolean = 1,
  bannerFlag = false,
  now = new Date(),
): Promise<PageResult<Offer>> {
  const filters: Filters = typeof filtersOrPage === "number" ? { q: "", brand: "", category: "" } : filtersOrPage;
  const page = typeof filtersOrPage === "number" ? filtersOrPage : (typeof pageOrBanner === "number" ? pageOrBanner : 1);
  const banner = typeof filtersOrPage === "number" ? Boolean(pageOrBanner) : bannerFlag;
  const nowIso = now.toISOString();

  let query = publicClient().from("offers")
    .select(
      "id,brand_id,brand:brands(name),title,subtitle,badge_text,image_url,starts_at,ends_at,matching_brand:brands()",
      banner ? {} : { count: "exact" },
    )
    .eq("is_active", true)
    .or(`starts_at.is.null,starts_at.lte.${nowIso}`)
    .or(`ends_at.is.null,ends_at.gte.${nowIso}`)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (filters.brand) query = query.eq("brand_id", filters.brand);
  if (filters.q) {
    const { pattern, expression } = catalogueSearch(filters.q);
    query = query.filter("matching_brand.name", "imatch", pattern).or(expression);
  }
  if (banner) query = query.eq("show_on_banner", true).limit(6);
  else {
    const start = (page - 1) * PAGE_SIZE;
    query = query.range(start, start + PAGE_SIZE - 1);
  }
  const response = await query;
  if (response.status === 416) return { items: [], total: response.count ?? 0 };
  return { items: read(response, offer.array(), "offers"), total: response.count ?? 0 };
}
