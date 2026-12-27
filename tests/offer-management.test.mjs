import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

const id = "10000000-0000-4000-8000-000000000031";
const brandId = "10000000-0000-4000-8000-000000000032";
const updatedAt = "2026-12-27T04:30:00+00:00";

const env = { authorized: true, paths: [], calls: [], responses: [] };
globalThis.offerTestEnvironment = env;

const authStub = `export async function requireAdmin() {
  const env = globalThis.offerTestEnvironment;
  if (!env.authorized) throw new Error("Sign in required");
  return { client: env.client };
}`;
const cacheStub = "export const revalidatePath = path => globalThis.offerTestEnvironment.paths.push(path);";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const stub = { "server-only": "export {};", "@/lib/auth/admin": authStub, "next/cache": cacheStub }[specifier];
    if (stub) return { url: `data:text/javascript,${encodeURIComponent(stub)}`, shortCircuit: true };
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    if (specifier === "./product-photo") return nextResolve("./product-photo.ts", context);
    return nextResolve(specifier, context);
  },
});

const { saveOffer, changeOffer } = await import("../src/actions/offers.ts");
const { getAdminOffers } = await import("../src/lib/admin/offer-data.ts");
const { getOfferStatus, istInputToUtc, offerFields, readOfferFilters, utcToIstInput } = await import("../src/lib/admin/offers.ts");
hooks.deregister();

env.client = createClient("https://supabase.example.test", "test-key", {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: async (input, init) => {
      const url = new URL(input);
      env.calls.push({
        method: init.method,
        path: url.pathname,
        params: url.searchParams,
        prefer: new Headers(init.headers).get("prefer"),
        body: init.body ? JSON.parse(init.body) : undefined,
      });
      return env.responses.shift() ?? Response.json({ message: "Unexpected request" }, { status: 400 });
    },
  },
});

function reset(...responses) {
  Object.assign(env, { authorized: true, paths: [], calls: [], responses });
}

function form(overrides = {}) {
  const fields = new FormData();
  for (const [key, value] of Object.entries({
    id,
    title: "  Diwali Wholesale Offer  ",
    subtitle: "  Special wholesale rates  ",
    badge_text: "  FESTIVE  ",
    brand_id: brandId,
    starts_at: "2026-12-27T09:00",
    ends_at: "2026-12-31T21:30",
    is_active: "on",
    show_on_banner: "on",
    ...overrides,
  })) {
    if (value !== null) fields.set(key, value);
  }
  return fields;
}

test("IST helpers convert datetime-local values accurately and reject invalid calendar dates", () => {
  assert.equal(istInputToUtc("2026-12-27T09:00"), "2026-12-27T03:30:00.000Z");
  assert.equal(utcToIstInput("2026-12-27T03:30:00.000Z"), "2026-12-27T09:00");
  assert.equal(istInputToUtc("2026-02-30T10:00"), null);
  assert.equal(istInputToUtc("not-a-date"), null);
  assert.equal(istInputToUtc(""), null);
});

test("offerFields rejects invalid date ranges and normalizes optional fields", () => {
  const valid = offerFields.parse({
    title: "  New Year Sale ",
    subtitle: "  ",
    badge_text: " 10% OFF ",
    brand_id: "",
    starts_at: "2026-12-27T10:00",
    ends_at: "2026-12-27T10:00",
    is_active: true,
    show_on_banner: false,
  });
  assert.equal(valid.title, "New Year Sale");
  assert.equal(valid.subtitle, null);
  assert.equal(valid.badge_text, "10% OFF");
  assert.equal(valid.brand_id, null);
  assert.equal(valid.starts_at, valid.ends_at);

  const inverted = offerFields.safeParse({
    title: "Invalid range",
    subtitle: "",
    badge_text: "",
    brand_id: "",
    starts_at: "2026-12-28T10:00",
    ends_at: "2026-12-27T10:00",
    is_active: true,
    show_on_banner: true,
  });
  assert.equal(inverted.success, false);
});

test("getOfferStatus distinguishes hidden, scheduled, active and expired offers inclusively", () => {
  const now = new Date("2026-12-27T12:00:00.000Z");
  assert.equal(getOfferStatus({ is_active: false, starts_at: null, ends_at: null }, now), "hidden");
  assert.equal(getOfferStatus({ is_active: true, starts_at: "2026-12-27T12:00:01.000Z", ends_at: null }, now), "scheduled");
  assert.equal(getOfferStatus({ is_active: true, starts_at: "2026-12-27T12:00:00.000Z", ends_at: "2026-12-27T12:00:00.000Z" }, now), "active");
  assert.equal(getOfferStatus({ is_active: true, starts_at: null, ends_at: "2026-12-27T11:59:59.000Z" }, now), "expired");
});

test("saveOffer and changeOffer enforce admin authorization before touching Supabase", async () => {
  reset();
  env.authorized = false;
  await assert.rejects(() => saveOffer(undefined, form()), /Sign in required/);
  await assert.rejects(() => changeOffer({ id, updated_at: updatedAt, intent: "delete" }), /Sign in required/);
  assert.equal(env.calls.length, 0);
});

test("saveOffer creates and version-updates offers without overwriting existing media columns", async () => {
  reset(Response.json([{ id }]));
  const created = await saveOffer(undefined, form());
  assert.equal(created.success, true);
  assert.equal(env.calls[0].method, "POST");
  assert.equal(env.calls[0].path, "/rest/v1/offers");
  assert.equal(env.calls[0].body.starts_at, "2026-12-27T03:30:00.000Z");
  assert.equal("image_url" in env.calls[0].body, false);
  assert.deepEqual(env.paths, ["/admin/offers", "/admin", "/admin/brands", "/offers", "/"]);

  reset(Response.json([{ image_url: null, image_path: null }]), Response.json([{ id }]), Response.json([]));
  const updated = await saveOffer(undefined, form({ updated_at: updatedAt, title: "Updated Offer" }));
  assert.equal(updated.success, true);
  assert.equal(env.calls[1].method, "PATCH");
  assert.equal(env.calls[1].params.get("id"), `eq.${id}`);
  assert.equal(env.calls[1].params.get("updated_at"), `eq.${updatedAt}`);
  assert.equal("image_url" in env.calls[1].body, false);

  const stale = await saveOffer(undefined, form({ updated_at: updatedAt }));
  assert.equal(stale.success, undefined);
  assert.match(stale.message, /changed or is unavailable/);
});

test("changeOffer toggles visibility and blocks deletion when poster media exists", async () => {
  reset(Response.json([{ id }]));
  const hidden = await changeOffer({ id, updated_at: updatedAt, intent: "visibility", is_active: false });
  assert.equal(hidden.success, true);
  assert.equal(env.calls[0].method, "PATCH");
  assert.deepEqual(env.calls[0].body, { is_active: false });

  reset(Response.json([{ image_url: "https://media.example.test/offers/a.webp", image_path: "offers/a.webp" }]));
  const blocked = await changeOffer({ id, updated_at: updatedAt, intent: "delete" });
  assert.equal(blocked.success, undefined);
  assert.match(blocked.message, /storage is unavailable/i);
  assert.equal(env.calls.length, 1);

  reset(Response.json([{ id, image_url: null, image_path: null }]), Response.json([{ id }]));
  const deleted = await changeOffer({ id, updated_at: updatedAt, intent: "delete" });
  assert.equal(deleted.success, true);
  assert.equal(env.calls[1].method, "DELETE");
});

test("getAdminOffers applies title search, status filters, brand filter and recovers 416 counts", async () => {
  const sample = {
    id,
    brand: { id: brandId, name: "Dabur" },
    title: "Monsoon Offer",
    subtitle: null,
    badge_text: "HOT",
    image_url: null,
    starts_at: null,
    ends_at: null,
    is_active: true,
    show_on_banner: true,
    updated_at: updatedAt,
  };
  reset(
    Response.json([sample], { status: 200, headers: { "Content-Range": "0-0/1" } }),
  );
  const now = new Date("2026-12-27T12:00:00.000Z");
  const filters = readOfferFilters({ q: "Monsoon (1)", status: "active", brand: brandId });
  const result = await getAdminOffers(env.client, filters, 1, now);
  assert.equal(result?.total, 1);
  assert.equal(result?.entries.length, 1);
  assert.equal(env.calls[0].params.get("brand_id"), `eq.${brandId}`);
  assert.equal(env.calls[0].params.get("title"), "imatch.Monsoon \\(1\\)");
  assert.equal(env.calls[0].params.get("is_active"), "eq.true");

  reset(
    Response.json({ code: "PGRST103" }, { status: 416 }),
    new Response(null, { status: 200, headers: { "Content-Range": "0-23/24" } }),
  );
  const recovered = await getAdminOffers(env.client, readOfferFilters({ status: "hidden" }), 2, now);
  assert.deepEqual(recovered, { entries: [], total: 24 });
});
