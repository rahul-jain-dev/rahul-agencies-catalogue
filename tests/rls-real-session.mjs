// Real-session Supabase RLS & CRUD verification against the isolated test project.
// Usage: node tests/rls-real-session.mjs (reads .env.test.local)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { assertIsolatedTestEnvironment } from "./helpers/env-guard.mjs";

function loadTestEnv() {
  const raw = readFileSync(resolve(process.cwd(), ".env.test.local"), "utf8");
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
  }
  return env;
}

const env = loadTestEnv();
assertIsolatedTestEnvironment(env, { requireR2Credentials: false });

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
assert.ok(env.TEST_ADMIN_PASSWORD, "TEST_ADMIN_PASSWORD is required in .env.test.local");
assert.ok(env.TEST_USER_EMAIL && env.TEST_USER_PASSWORD, "TEST_USER_EMAIL and TEST_USER_PASSWORD are required in .env.test.local");

function makeClient() {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

const anonClient = makeClient();
const userClient = makeClient();
const adminClient = makeClient();

const { data: userAuth, error: userAuthErr } = await userClient.auth.signInWithPassword({
  email: env.TEST_USER_EMAIL,
  password: env.TEST_USER_PASSWORD,
});
assert.ifError(userAuthErr);
assert.equal(userAuth.user?.email?.toLowerCase(), env.TEST_USER_EMAIL.toLowerCase());

const { data: adminAuth, error: adminAuthErr } = await adminClient.auth.signInWithPassword({
  email: env.ADMIN_EMAIL,
  password: env.TEST_ADMIN_PASSWORD,
});
assert.ifError(adminAuthErr);
assert.equal(adminAuth.user?.id, env.ADMIN_USER_ID);
assert.equal(adminAuth.user?.email?.toLowerCase(), env.ADMIN_EMAIL.toLowerCase());

const cleanup = {
  offerIds: [],
  catalogueIds: [],
  productIds: [],
  brandIds: [],
  categoryIds: [],
  restoreStoreSettings: false,
  originalAbout: null,
};

function assertRlsRejected(res, label) {
  assert.ok(res.error, `${label}: expected RLS/permission rejection, got success`);
}

try {
  // 1. Public read checks on seeded data
  for (const [label, client] of [["anon", anonClient], ["non-admin", userClient], ["admin", adminClient]]) {
    const cats = await client.from("categories").select("id", { count: "exact", head: true });
    assert.ifError(cats.error);
    assert.equal(cats.count, 36, `${label} should read 36 categories`);

    const brands = await client.from("brands").select("id", { count: "exact", head: true });
    assert.ifError(brands.error);
    assert.equal(brands.count, 42, `${label} should read 42 brands`);

    const settings = await client.from("store_settings").select("store_name").single();
    assert.ifError(settings.error);
    assert.equal(settings.data.store_name, "Rahul Agencies");
  }

  // Private schema must not be readable via Data API
  for (const [label, client] of [["anon", anonClient], ["non-admin", userClient]]) {
    const priv = await client.schema("catalogue_private").from("admin_config").select("*");
    assert.ok(priv.error, `${label} must not read catalogue_private.admin_config`);
  }
  console.log("1. Public read restrictions & private schema isolation passed.");

  // 2. Unauthorized mutations rejected for anon and non-admin
  for (const [label, client] of [["anon", anonClient], ["non-admin", userClient]]) {
    assertRlsRejected(await client.from("categories").insert({ name: "__unauth_cat__" }), `${label} insert category`);
    assertRlsRejected(await client.from("brands").insert({ name: "__unauth_brand__" }), `${label} insert brand`);
    const settingsUpd = await client
      .from("store_settings")
      .update({ store_name: "Tampered" })
      .eq("id", "00000000-0000-0000-0000-000000000001")
      .select("id");
    assert.ok(settingsUpd.error || settingsUpd.data?.length === 0, `${label} update store_settings`);
  }
  console.log("2. Unauthorized anon/non-admin mutation rejections passed.");

  // 3. Authorized admin CRUD: category, brand, product, store_settings
  const { data: cat, error: catErr } = await adminClient
    .from("categories")
    .insert({ name: "__test_rls_category__" })
    .select("id, name")
    .single();
  assert.ifError(catErr);
  cleanup.categoryIds.push(cat.id);

  const { data: brand, error: brandErr } = await adminClient
    .from("brands")
    .insert({ name: "__test_rls_brand__" })
    .select("id, name")
    .single();
  assert.ifError(brandErr);
  cleanup.brandIds.push(brand.id);

  const { data: prod, error: prodErr } = await adminClient
    .from("products")
    .insert({
      name: "__test_rls_product__",
      brand_id: brand.id,
      category_id: cat.id,
      mrp: 120,
      selling_price: 95,
      in_stock: true,
    })
    .select("id, name, selling_price, in_stock")
    .single();
  assert.ifError(prodErr);
  cleanup.productIds.push(prod.id);

  // Anon & non-admin can read the product, cannot update/delete it
  for (const [label, client] of [["anon", anonClient], ["non-admin", userClient]]) {
    const readProd = await client.from("products").select("id, name").eq("id", prod.id).single();
    assert.ifError(readProd.error);
    assert.equal(readProd.data.name, "__test_rls_product__");

    const upd = await client.from("products").update({ selling_price: 1 }).eq("id", prod.id).select("id");
    assert.ok(upd.error || upd.data?.length === 0, `${label} must not update product`);

    const del = await client.from("products").delete().eq("id", prod.id).select("id");
    assert.ok(del.error || del.data?.length === 0, `${label} must not delete product`);
  }

  // Distinct RPCs include only referenced brand/category
  const distCats = await anonClient.rpc("get_distinct_categories");
  assert.ifError(distCats.error);
  assert.equal(distCats.data.length, 1);
  assert.equal(distCats.data[0].id, cat.id);

  const distBrands = await anonClient.rpc("get_distinct_brands");
  assert.ifError(distBrands.error);
  assert.equal(distBrands.data.length, 1);
  assert.equal(distBrands.data[0].id, brand.id);

  // Admin updates product and store_settings
  const { error: prodUpdErr } = await adminClient
    .from("products")
    .update({ selling_price: 90, in_stock: false })
    .eq("id", prod.id);
  assert.ifError(prodUpdErr);

  const { data: beforeSettings } = await adminClient.from("store_settings").select("about_description").single();
  cleanup.originalAbout = beforeSettings?.about_description ?? null;
  cleanup.restoreStoreSettings = true;

  const { error: setUpdErr } = await adminClient
    .from("store_settings")
    .update({ about_description: "__test_rls_about__" })
    .eq("id", "00000000-0000-0000-0000-000000000001");
  assert.ifError(setUpdErr);

  const { data: readSettings } = await anonClient.from("store_settings").select("about_description").single();
  assert.equal(readSettings.about_description, "__test_rls_about__");
  console.log("3. Authorized admin CRUD & distinct RPCs passed.");

  // 4. Hidden catalogues & inactive/scheduled/expired offer visibility
  const { data: catRows, error: cataErr } = await adminClient
    .from("company_catalogues")
    .insert([
      {
        brand_id: brand.id,
        title: "__test_active_catalogue__",
        file_type: "link",
        file_url: "https://example.com/active.pdf",
        is_active: true,
      },
      {
        brand_id: brand.id,
        title: "__test_hidden_catalogue__",
        file_type: "link",
        file_url: "https://example.com/hidden.pdf",
        is_active: false,
      },
    ])
    .select("id, is_active");
  assert.ifError(cataErr);
  cleanup.catalogueIds.push(...catRows.map((r) => r.id));

  const now = Date.now();
  const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
  const { data: offerRows, error: offErr } = await adminClient
    .from("offers")
    .insert([
      {
        brand_id: brand.id,
        title: "__test_offer_active__",
        is_active: true,
        show_on_banner: true,
        starts_at: iso(-3600_000),
        ends_at: iso(3600_000),
      },
      {
        brand_id: brand.id,
        title: "__test_offer_inactive__",
        is_active: false,
        show_on_banner: true,
        starts_at: iso(-3600_000),
        ends_at: iso(3600_000),
      },
      {
        brand_id: brand.id,
        title: "__test_offer_scheduled__",
        is_active: true,
        show_on_banner: true,
        starts_at: iso(7200_000),
        ends_at: iso(14_400_000),
      },
      {
        brand_id: brand.id,
        title: "__test_offer_expired__",
        is_active: true,
        show_on_banner: true,
        starts_at: iso(-14_400_000),
        ends_at: iso(-7200_000),
      },
    ])
    .select("id, title");
  assert.ifError(offErr);
  cleanup.offerIds.push(...offerRows.map((r) => r.id));

  // Admin sees all 2 catalogues and 4 offers
  const adminCats = await adminClient.from("company_catalogues").select("id");
  assert.equal(adminCats.data.length, 2);
  const adminOffers = await adminClient.from("offers").select("id");
  assert.equal(adminOffers.data.length, 4);

  // Anon & non-admin see ONLY 1 active catalogue and 1 currently active offer
  for (const [label, client] of [["anon", anonClient], ["non-admin", userClient]]) {
    const pubCats = await client.from("company_catalogues").select("id, title");
    assert.ifError(pubCats.error);
    assert.equal(pubCats.data.length, 1, `${label} should see only 1 active catalogue`);
    assert.equal(pubCats.data[0].title, "__test_active_catalogue__");

    const pubOffers = await client.from("offers").select("id, title");
    assert.ifError(pubOffers.error);
    assert.equal(pubOffers.data.length, 1, `${label} should see only 1 active offer`);
    assert.equal(pubOffers.data[0].title, "__test_offer_active__");

    assertRlsRejected(
      await client.from("company_catalogues").insert({
        brand_id: brand.id,
        title: "__unauth_cat__",
        file_type: "link",
        file_url: "https://example.com/u.pdf",
      }),
      `${label} insert catalogue`
    );
    assertRlsRejected(
      await client.from("offers").insert({ title: "__unauth_offer__", is_active: true }),
      `${label} insert offer`
    );
  }
  console.log("4. Hidden catalogues and inactive/scheduled/expired offer visibility checks passed.");
} finally {
  if (cleanup.offerIds.length) {
    await adminClient.from("offers").delete().in("id", cleanup.offerIds);
  }
  if (cleanup.catalogueIds.length) {
    await adminClient.from("company_catalogues").delete().in("id", cleanup.catalogueIds);
  }
  if (cleanup.productIds.length) {
    await adminClient.from("products").delete().in("id", cleanup.productIds);
  }
  if (cleanup.brandIds.length) {
    await adminClient.from("brands").delete().in("id", cleanup.brandIds);
  }
  if (cleanup.categoryIds.length) {
    await adminClient.from("categories").delete().in("id", cleanup.categoryIds);
  }
  if (cleanup.restoreStoreSettings) {
    await adminClient.from("store_settings").update({ about_description: cleanup.originalAbout }).eq("id", "00000000-0000-0000-0000-000000000001");
  }

  const [cats, brands, prods, catas, offs] = await Promise.all([
    adminClient.from("categories").select("id", { count: "exact", head: true }),
    adminClient.from("brands").select("id", { count: "exact", head: true }),
    adminClient.from("products").select("id", { count: "exact", head: true }),
    adminClient.from("company_catalogues").select("id", { count: "exact", head: true }),
    adminClient.from("offers").select("id", { count: "exact", head: true }),
  ]);
  assert.equal(cats.count, 36, "Cleanup: categories should be 36");
  assert.equal(brands.count, 42, "Cleanup: brands should be 42");
  assert.equal(prods.count, 0, "Cleanup: products should be 0");
  assert.equal(catas.count, 0, "Cleanup: catalogues should be 0");
  assert.equal(offs.count, 0, "Cleanup: offers should be 0");

  await userClient.auth.signOut({ scope: "local" });
  await adminClient.auth.signOut({ scope: "local" });
  console.log("5. Cleanup & sign-out verified (36 categories, 42 brands, 0 disposable records).");
}
