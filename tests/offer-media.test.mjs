import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

const id = "10000000-0000-4000-8000-000000000041";
const oldPosterId = "10000000-0000-4000-8000-000000000042";
const updatedAt = "2026-12-27T05:00:00+00:00";
const publicBase = "https://media.example.test";

const env = {
  authorized: true,
  paths: [],
  calls: [],
  responses: [],
  r2: new Map(),
};
globalThis.offerMediaTestEnv = env;

const authStub = `export async function requireAdmin() {
  const env = globalThis.offerMediaTestEnv;
  if (!env.authorized) throw new Error("Sign in required");
  return { client: env.client };
}
export async function getAdmin() {
  const env = globalThis.offerMediaTestEnv;
  return env.authorized ? { client: env.client } : null;
}`;
const cacheStub = "export const revalidatePath = path => globalThis.offerMediaTestEnv.paths.push(path);";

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

process.env.R2_ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
process.env.R2_BUCKET_NAME = "rahul-agencies-media-dev";
process.env.R2_ACCESS_KEY_ID = "test-access-key";
process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
process.env.R2_PUBLIC_BASE_URL = publicBase;

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === "supabase.example.test") {
    env.calls.push({
      method: init.method,
      path: url.pathname,
      params: url.searchParams,
      body: init.body ? JSON.parse(init.body) : undefined,
    });
    const next = env.responses.shift();
    if (typeof next === "function") return next();
    return next ?? Response.json({ message: "Unexpected Supabase request" }, { status: 400 });
  }
  if (url.hostname.endsWith(".r2.cloudflarestorage.com")) {
    const key = url.pathname.replace(/^\/[^/]+\//, "");
    const method = input instanceof Request ? input.method : (init?.method ?? "GET");
    if (method === "PUT") {
      const bytes = input instanceof Request ? new Uint8Array(await input.arrayBuffer()) : new Uint8Array(init.body);
      env.r2.set(key, bytes);
      return new Response(null, { status: 200 });
    }
    if (method === "DELETE") {
      const existed = env.r2.delete(key);
      return new Response(null, { status: existed ? 204 : 404 });
    }
  }
  return originalFetch(input, init);
};

const { POST } = await import("../src/app/admin/offers/save/route.ts");
const { saveOfferWithMedia } = await import("../src/lib/admin/offer-save.ts");
const { prepareOfferPoster } = await import("../src/lib/admin/offer-storage.ts");
const { changeOffer } = await import("../src/actions/offers.ts");
const { OFFER_POSTER_MAX_BYTES, offerBodyMaxBytes } = await import("../src/lib/media/offer-poster.ts");
hooks.deregister();

env.client = createClient("https://supabase.example.test", "test-key", {
  auth: { persistSession: false, autoRefreshToken: false },
});

const extendedWebp = Uint8Array.from(
  Buffer.from("UklGRl4AAABXRUJQVlA4WAoAAAAQAAAAAwAAAgAAQUxQSAoAAAABB1DAiAhERP8DVlA4IC4AAADQAQCdASoEAAMAAUAmJaACdLoB+AADsAD+6Wkf+dg2Jdrxz/+oM+QZ8gz9PAAA", "base64"),
);

function webpFile(width = 1600, height = 900, minSize = 0) {
  const base = extendedWebp;
  const extra = minSize > base.length ? minSize - base.length : 0;
  const bytes = new Uint8Array(base.length + extra);
  bytes.set(base, 0);
  const view = new DataView(bytes.buffer);
  const w = width - 1;
  const h = height - 1;
  bytes[24] = w & 0xff;
  bytes[25] = (w >> 8) & 0xff;
  bytes[26] = (w >> 16) & 0xff;
  bytes[27] = h & 0xff;
  bytes[28] = (h >> 8) & 0xff;
  bytes[29] = (h >> 16) & 0xff;
  view.setUint16(62, width, true);
  view.setUint16(64, height, true);
  if (extra > 0) {
    view.setUint32(4, bytes.length - 8, true);
    view.setUint32(52, view.getUint32(52, true) + extra, true);
  }
  return new File([bytes], "offer.webp", { type: "image/webp" });
}

function reset(...responses) {
  Object.assign(env, { authorized: true, paths: [], calls: [], responses });
  env.r2.clear();
}

function form(overrides = {}) {
  const fields = new FormData();
  for (const [key, value] of Object.entries({
    id,
    title: "Monsoon Offer",
    subtitle: "Valid on wholesale packs",
    badge_text: "SAVE 10%",
    brand_id: "",
    starts_at: "",
    ends_at: "",
    is_active: "on",
    show_on_banner: "on",
    ...overrides,
  })) {
    if (value !== null) fields.set(key, value);
  }
  return fields;
}

test("prepareOfferPoster accepts still WebP up to 1600px and 350 KB and rejects invalid or oversized files", async () => {
  assert.ok((await prepareOfferPoster(webpFile(1600, 1200, 64))).upload);
  assert.match((await prepareOfferPoster(webpFile(1601, 1200, 64))).message, /1600px/);
  assert.match((await prepareOfferPoster(webpFile(800, 600, OFFER_POSTER_MAX_BYTES + 1))).message, /350 KB/);
  assert.match((await prepareOfferPoster(new File(["not-webp"], "bad.png", { type: "image/png" }))).message, /WebP/);
});

test("POST /admin/offers/save enforces origin, auth, multipart, and body size limits", async () => {
  reset();
  const makeReq = (body, origin = "https://admin.example.test", headers = {}) =>
    new Request("https://admin.example.test/admin/offers/save", {
      method: "POST",
      headers: { origin, host: "admin.example.test", ...headers },
      body,
      duplex: "half",
    });

  assert.equal((await POST(makeReq(form(), "https://evil.example.test"))).status, 403);
  env.authorized = false;
  assert.equal((await POST(makeReq(form()))).status, 401);
  env.authorized = true;
  assert.equal((await POST(makeReq(form(), "https://admin.example.test", { "Content-Length": String(offerBodyMaxBytes + 1) }))).status, 413);

  const oversized = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(offerBodyMaxBytes + 1));
      controller.close();
    },
  });
  assert.equal((await POST(makeReq(oversized, "https://admin.example.test", { "Content-Type": "multipart/form-data; boundary=x" }))).status, 413);
});

test("saveOfferWithMedia uploads poster, replaces old poster, removes poster, and protects shared media", async () => {
  // Create with poster
  reset(Response.json([{ id }]));
  const created = await saveOfferWithMedia(env.client, form({ poster_file: webpFile() }));
  assert.equal(created.success, true);
  assert.equal(env.r2.size, 1);
  const [uploadedKey] = [...env.r2.keys()];
  assert.match(uploadedKey, /^offers\/[0-9a-f-]+\.webp$/);
  assert.equal(env.calls[0].body.image_path, uploadedKey);
  assert.equal(env.calls[0].body.image_url, `${publicBase}/${uploadedKey}`);

  // Replace poster -> old key deleted when unreferenced
  const oldKey = `offers/${oldPosterId}.webp`;
  const oldUrl = `${publicBase}/${oldKey}`;
  reset(
    Response.json([{ image_url: oldUrl, image_path: oldKey }]),
    Response.json([{ id }]),
    new Response(null, { status: 200, headers: { "Content-Range": "0-0/0" } }),
    new Response(null, { status: 200, headers: { "Content-Range": "0-0/0" } }),
  );
  env.r2.set(oldKey, new Uint8Array([1, 2, 3]));
  const replaced = await saveOfferWithMedia(env.client, form({ updated_at: updatedAt, poster_file: webpFile() }));
  assert.equal(replaced.success, true);
  assert.equal(env.r2.has(oldKey), false);
  assert.equal(env.r2.size, 1);

  // Remove poster -> shared reference keeps oldKey in R2
  reset(
    Response.json([{ image_url: oldUrl, image_path: oldKey }]),
    Response.json([{ id }]),
    new Response(null, { status: 200, headers: { "Content-Range": "0-0/1" } }),
    new Response(null, { status: 200, headers: { "Content-Range": "0-0/0" } }),
  );
  env.r2.set(oldKey, new Uint8Array([1, 2, 3]));
  const removed = await saveOfferWithMedia(env.client, form({ updated_at: updatedAt, remove_poster: "yes" }));
  assert.equal(removed.success, true);
  assert.equal(env.calls[1].body.image_url, null);
  assert.equal(env.calls[1].body.image_path, null);
  assert.equal(env.r2.has(oldKey), true);
});

test("saveOfferWithMedia cleans up new poster on definite rejection and retains on ambiguous response", async () => {
  reset(Response.json({ code: "23503", message: "FK violation" }, { status: 400 }));
  const rejected = await saveOfferWithMedia(env.client, form({ poster_file: webpFile() }));
  assert.equal(rejected.success, undefined);
  assert.equal(env.r2.size, 0);

  reset(Response.json({ code: "57014", message: "timeout" }, { status: 500 }));
  const ambiguous = await saveOfferWithMedia(env.client, form({ poster_file: webpFile() }));
  assert.equal(ambiguous.success, undefined);
  assert.match(ambiguous.warning, /kept while the save is verified/);
  assert.equal(env.r2.size, 1);
});

test("changeOffer deletes offer poster after confirmed DB delete and leaves untouched on stale delete", async () => {
  const key = `offers/${oldPosterId}.webp`;
  const url = `${publicBase}/${key}`;

  reset(Response.json([]));
  env.r2.set(key, new Uint8Array([1, 2, 3]));
  const stale = await changeOffer({ id, updated_at: updatedAt, intent: "delete" });
  assert.equal(stale.success, undefined);
  assert.equal(env.r2.has(key), true);

  reset(
    Response.json([{ image_url: url, image_path: key }]),
    Response.json([{ id }]),
    new Response(null, { status: 200, headers: { "Content-Range": "0-0/0" } }),
    new Response(null, { status: 200, headers: { "Content-Range": "0-0/0" } }),
  );
  env.r2.set(key, new Uint8Array([1, 2, 3]));
  const deleted = await changeOffer({ id, updated_at: updatedAt, intent: "delete" });
  assert.equal(deleted.success, true);
  assert.equal(env.r2.has(key), false);
});

test.after(() => {
  globalThis.fetch = originalFetch;
});
