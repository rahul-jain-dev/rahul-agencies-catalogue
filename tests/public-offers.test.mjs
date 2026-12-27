import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { NextRequest } from "next/server.js";

const brandId = "10000000-0000-4000-8000-000000000051";
const offerId = "10000000-0000-4000-8000-000000000052";
const now = new Date("2026-12-27T12:00:00.000Z");

const env = { calls: [], responses: [] };

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    if (specifier === "server-only") return { url: `data:text/javascript,${encodeURIComponent("export {};")}`, shortCircuit: true };
    if (specifier === "@/lib/supabase/config") {
      return {
        url: `data:text/javascript,${encodeURIComponent(
          `export function getSupabaseConfig() { return { url: "https://supabase.example.test", key: "sb_publishable_test_key" }; }`,
        )}`,
        shortCircuit: true,
      };
    }
    if (specifier === "./query") return nextResolve("./query.ts", context);
    if (specifier === "./format") return nextResolve("./format.ts", context);
    if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  env.calls.push({ method: init?.method ?? "GET", path: url.pathname, params: url.searchParams });
  const next = env.responses.shift();
  if (typeof next === "function") return next();
  return next ?? Response.json({ message: "Unexpected request" }, { status: 500 });
};

const { getOfferBrands, getOffers } = await import("../src/lib/storefront/data.ts");
const { GET } = await import("../src/app/api/storefront/route.ts");
const { readFilters, PAGE_SIZE } = await import("../src/lib/storefront/query.ts");
hooks.deregister();

function reset(...responses) {
  env.calls = [];
  env.responses = responses;
}

const sampleOffer = {
  id: offerId,
  brand_id: brandId,
  brand: { name: "Dabur" },
  title: "Winter Wholesale Offer",
  subtitle: "Limited stock promotional pack",
  badge_text: "FESTIVE",
  image_url: "https://media.example.test/offers/winter.webp",
  starts_at: "2026-12-27T00:00:00+00:00",
  ends_at: "2026-12-31T23:59:59+00:00",
};

test("getOfferBrands queries brands with active and currently valid offers", async () => {
  reset(Response.json([{ id: brandId, name: "Dabur" }]));
  const brands = await getOfferBrands(now);
  assert.deepEqual(brands, [{ id: brandId, name: "Dabur" }]);
  const [call] = env.calls;
  assert.equal(call.path, "/rest/v1/brands");
  assert.equal(call.params.get("offers.is_active"), "eq.true");
  assert.equal(call.params.get("offers.or"), `(starts_at.is.null,starts_at.lte.${now.toISOString()})`);
});

test("getOffers enforces active and inclusive date bounds, search, brand filter, and pagination", async () => {
  reset(
    new Response(JSON.stringify([sampleOffer]), {
      status: 200,
      headers: { "Content-Type": "application/json", "Content-Range": "0-0/1" },
    }),
  );
  const filters = readFilters({ q: "Winter (2026)", brand: brandId }, false);
  const result = await getOffers(filters, 1, false, now);
  assert.equal(result.total, 1);
  assert.equal(result.items[0].brand_id, brandId);

  const [call] = env.calls;
  assert.equal(call.path, "/rest/v1/offers");
  assert.equal(call.params.get("is_active"), "eq.true");
  assert.equal(call.params.get("brand_id"), `eq.${brandId}`);
  assert.equal(call.params.get("matching_brand.name"), "imatch.Winter \\(2026\\)");
  assert.equal(call.params.get("limit"), String(PAGE_SIZE));
  assert.deepEqual(call.params.getAll("or"), [
    `(starts_at.is.null,starts_at.lte.${now.toISOString()})`,
    `(ends_at.is.null,ends_at.gte.${now.toISOString()})`,
    '(title.imatch."Winter \\\\(2026\\\\)",matching_brand.not.is.null)',
  ]);
});

test("getOffers banner mode filters show_on_banner=true and limits to 6 items", async () => {
  reset(Response.json([sampleOffer]));
  const result = await getOffers(1, true, true, now);
  assert.equal(result.items.length, 1);
  const [call] = env.calls;
  assert.equal(call.params.get("show_on_banner"), "eq.true");
  assert.equal(call.params.get("limit"), "6");
});

test("storefront API route serves active offers with no-store and safe error handling", async () => {
  reset(
    new Response(JSON.stringify([sampleOffer]), {
      status: 200,
      headers: { "Content-Type": "application/json", "Content-Range": "0-0/1" },
    }),
  );
  const ok = await GET(new NextRequest(`https://store.example.test/api/storefront?collection=offers&brand=${brandId}&page=1`));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  const payload = await ok.json();
  assert.equal(payload.total, 1);
  assert.equal(payload.items[0].id, offerId);

  reset(() => { throw new Error("DB down"); });
  const unavailable = await GET(new NextRequest("https://store.example.test/api/storefront?collection=offers"));
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { message: "The results could not be loaded." });
});

test.after(() => {
  globalThis.fetch = originalFetch;
});
