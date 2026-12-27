import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { NextRequest } from "next/server.js";

const brandId = "10000000-0000-4000-8000-000000000010";
const catalogueId = "10000000-0000-4000-8000-000000000020";
const updatedAt = "2026-12-25T10:00:00+00:00";

const env = {
  calls: [],
  responses: [],
};

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    if (specifier === "server-only") {
      return { url: `data:text/javascript,${encodeURIComponent("export {};")}`, shortCircuit: true };
    }
    if (specifier === "@/lib/supabase/config") {
      return {
        url: `data:text/javascript,${encodeURIComponent(
          `export function getSupabaseConfig() { return { url: "https://supabase.example.test", key: "sb_publishable_test_key" }; }`,
        )}`,
        shortCircuit: true,
      };
    }
    if (specifier === "./query") {
      return nextResolve("./query.ts", context);
    }
    if (specifier === "./format") {
      return nextResolve("./format.ts", context);
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  env.calls.push({
    method: init?.method ?? "GET",
    path: url.pathname,
    params: url.searchParams,
  });
  const next = env.responses.shift();
  if (typeof next === "function") return next();
  return next ?? Response.json({ message: "Unexpected request" }, { status: 500 });
};

const { getCatalogueBrands, getCatalogues, isManagedPdfUrl } = await import("../src/lib/storefront/data.ts");
const { GET } = await import("../src/app/api/storefront/route.ts");
const { readFilters, PAGE_SIZE } = await import("../src/lib/storefront/query.ts");
const { safeHttps } = await import("../src/lib/storefront/format.ts");
hooks.deregister();

function reset(...responses) {
  env.calls = [];
  env.responses = responses;
}

const sampleCatalogue = {
  id: catalogueId,
  brand_id: brandId,
  brand: { name: "Dabur" },
  title: "Winter Range 2026",
  description: "Full wholesale price list",
  updated_at: updatedAt,
  file_type: "pdf",
  file_url: "https://media.example.test/catalogues/winter.pdf",
  cover_url: "https://media.example.test/covers/winter.webp",
};

test("getCatalogueBrands requests only brands with active catalogues ordered by name", async () => {
  reset(Response.json([{ id: brandId, name: "Dabur" }]));
  const brands = await getCatalogueBrands();
  assert.deepEqual(brands, [{ id: brandId, name: "Dabur" }]);
  assert.equal(env.calls.length, 1);
  const [call] = env.calls;
  assert.equal(call.path, "/rest/v1/brands");
  assert.equal(call.params.get("select"), "id,name,company_catalogues!inner()");
  assert.equal(call.params.get("company_catalogues.is_active"), "eq.true");
  assert.equal(call.params.get("order"), "name.asc,id.asc");
});

test("getCatalogues filters active catalogues, escapes search for title and brand, and paginates 24 per page", async () => {
  reset(
    new Response(JSON.stringify([sampleCatalogue]), {
      status: 200,
      headers: { "Content-Type": "application/json", "Content-Range": "0-0/1" },
    }),
  );
  const filters = readFilters({ q: "Dabur (2026)", brand: brandId, category: brandId }, false);
  assert.equal(filters.category, "");
  const page = await getCatalogues(filters, 1);
  assert.equal(page.total, 1);
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].title, "Winter Range 2026");

  const [call] = env.calls;
  assert.equal(call.path, "/rest/v1/company_catalogues");
  assert.equal(call.params.get("is_active"), "eq.true");
  assert.equal(call.params.get("brand_id"), `eq.${brandId}`);
  assert.equal(call.params.get("matching_brand.name"), "imatch.Dabur \\(2026\\)");
  assert.equal(call.params.get("or"), '(title.imatch."Dabur \\\\(2026\\\\)",matching_brand.not.is.null)');
  assert.equal(call.params.get("limit"), String(PAGE_SIZE));
  assert.equal(call.params.get("offset"), "0");
});

test("getCatalogues returns empty items on HTTP 416 out-of-range page", async () => {
  reset(
    Response.json({ code: "PGRST103", message: "Requested range not satisfiable" }, {
      status: 416,
      headers: { "Content-Range": "*/5" },
    }),
  );
  const result = await getCatalogues({ q: "", brand: "", category: "" }, 3);
  assert.deepEqual(result, { items: [], total: 0 });
});

test("storefront API route serves active catalogues with no-store and safe error handling", async () => {
  reset(
    new Response(JSON.stringify([sampleCatalogue]), {
      status: 200,
      headers: { "Content-Type": "application/json", "Content-Range": "0-0/1" },
    }),
  );
  const ok = await GET(new NextRequest(`https://store.example.test/api/storefront?collection=catalogues&brand=${brandId}&page=1`));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  const payload = await ok.json();
  assert.equal(payload.total, 1);
  assert.equal(payload.items[0].id, catalogueId);

  const bad = await GET(new NextRequest("https://store.example.test/api/storefront?collection=other"));
  assert.equal(bad.status, 400);

  reset(() => {
    throw new Error("Sensitive upstream error");
  });
  const unavailable = await GET(new NextRequest("https://store.example.test/api/storefront?collection=catalogues"));
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { message: "The results could not be loaded." });
});

test("safeHttps accepts valid HTTPS URLs and rejects unsafe schemes or credentials", () => {
  assert.equal(safeHttps("https://example.test/doc.pdf"), "https://example.test/doc.pdf");
  assert.equal(safeHttps("http://example.test/doc.pdf"), null);
  assert.equal(safeHttps("javascript:alert(1)"), null);
  assert.equal(safeHttps("https://user:pass@example.test/doc.pdf"), null);
  assert.equal(safeHttps("https://example.test/a b.pdf"), null);
  assert.equal(safeHttps(null), null);
});

test("isManagedPdfUrl allows only managed R2 PDF URLs matching R2_PUBLIC_BASE_URL", () => {
  const base = "https://media.example.test";
  const valid = `https://media.example.test/catalogues/${catalogueId}.pdf`;
  assert.equal(isManagedPdfUrl(valid, base), true);
  assert.equal(isManagedPdfUrl(`${valid}?download=1`, base), false);
  assert.equal(isManagedPdfUrl(`${valid}#page=1`, base), false);
  assert.equal(isManagedPdfUrl("https://other.example.test/catalogues/10000000-0000-4000-8000-000000000020.pdf", base), false);
  assert.equal(isManagedPdfUrl(`https://media.example.test/covers/${catalogueId}.webp`, base), false);
  assert.equal(isManagedPdfUrl(valid, ""), false);
});

test.after(() => {
  globalThis.fetch = originalFetch;
});
