import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

const id = "10000000-0000-4000-8000-000000000001";
const brand = "10000000-0000-4000-8000-000000000002";
const updated_at = "2026-12-24T02:03:04.123456+00:00";
const baseUrl = "https://example.test/catalogue.pdf";
const version = { id, updated_at };
const link = {
  ...version, title: "Product range", description: null, is_active: true, brand: { id: brand, name: "Maker" },
  file_type: "link", file_url: baseUrl, file_path: null, cover_url: null, cover_path: null,
};

const environment = { authorized: true, paths: [], calls: [], responses: [] };
globalThis.catalogueTestEnvironment = environment;
const authStub = `export async function requireAdmin() {
  const env = globalThis.catalogueTestEnvironment;
  if (!env.authorized) throw new Error("Sign in required");
  return { client: env.client };
}
export async function getAdmin() {
  const env = globalThis.catalogueTestEnvironment;
  return env.authorized ? { client: env.client } : null;
}`;
const cacheStub = "export const revalidatePath = path => globalThis.catalogueTestEnvironment.paths.push(path);";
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
const { changeCatalogue } = await import("../src/actions/catalogues.ts");
const { saveCatalogue: save } = await import("../src/lib/admin/catalogue-save.ts");
const { POST } = await import("../src/app/admin/catalogues/save/route.ts");
const { cataloguePdfMaxBytes, catalogueBodyMaxBytes } = await import("../src/lib/media/catalogue-media.ts");
const { getAdminCatalogues } = await import("../src/lib/admin/catalogue-data.ts");
const { readFilters } = await import("../src/lib/storefront/query.ts");
hooks.deregister();

environment.client = createClient("https://supabase.example.test", "test-key", {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: async (input, init) => {
    const url = new URL(input);
    environment.timeline.push(`DB ${init.method}`);
    environment.calls.push({
      method: init.method, path: url.pathname, params: url.searchParams,
      prefer: new Headers(init.headers).get("prefer"), body: init.body ? JSON.parse(init.body) : undefined,
    });
    return environment.responses.shift() ?? Response.json({ message: "Unexpected request" }, { status: 400 });
  } },
});

function reset(...responses) {
  Object.assign(environment, { authorized: true, paths: [], calls: [], timeline: [], responses });
}

const saveCatalogue = fields => save(environment.client, fields);

function form(overrides = {}) {
  const fields = new FormData();
  for (const [key, value] of Object.entries({
    id, brand_id: brand, title: "  Product range  ", description: "  ", file_type: "link", file_url: baseUrl, ...overrides,
  })) {
    if (value !== null) fields.set(key, value);
  }
  return fields;
}

test("creates a hidden external catalogue with normalized fields and revalidates affected pages", async () => {
  reset(Response.json([{ id }]));
  const result = await saveCatalogue(form({ file_url: " https://EXAMPLE.test/catalogue.pdf " }));
  assert.equal(result.success, true);
  const [request] = environment.calls;
  assert.equal(request.path, "/rest/v1/company_catalogues");
  assert.equal(request.method, "POST");
  assert.deepEqual(request.body, {
    id, brand_id: brand, title: "Product range", description: null, is_active: false, file_type: "link", file_url: baseUrl, file_path: null,
  });
  assert.deepEqual(environment.paths, ["/admin/catalogues", "/admin", "/admin/brands", "/catalogues"]);
});

test("rejects malformed or unsafe external URLs and missing required fields before writing", async () => {
  reset();
  for (const url of [
    "", "http://example.test", "javascript:alert(1)", "https:///example.test", "https://",
    "https://user:pass@example.test", "https://@example.test", "https://example.test\\docs",
    "https://example.test/a b", "https://example.test/\u0000", `https://example.test/${"a".repeat(2048)}`, null,
  ]) {
    assert.equal((await saveCatalogue(form({ file_url: url }))).success, undefined, url);
  }
  for (const fields of [{ title: " " }, { brand_id: "bad-id" }, { updated_at: "not-a-version" }]) {
    assert.equal((await saveCatalogue(form(fields))).success, undefined);
  }
  assert.equal(environment.calls.length, 0);
});

test("updates a link by row version and preserves existing cover references", async () => {
  reset(Response.json([link]), Response.json([{ id }]), Response.json([]));
  const fields = form({ updated_at, is_active: "on", description: "  Updated range  " });
  assert.equal((await saveCatalogue(fields)).success, true);
  const [, request] = environment.calls;
  assert.equal(request.method, "PATCH");
  assert.equal(request.params.get("id"), `eq.${id}`);
  assert.equal(request.params.get("updated_at"), `eq.${updated_at}`);
  assert.deepEqual(request.body, {
    brand_id: brand, title: "Product range", description: "Updated range", is_active: true, file_type: "link", file_url: baseUrl, file_path: null,
  });
  assert.match((await saveCatalogue(fields)).message, /changed or is unavailable/);
});

test("updates uploaded catalogues with metadata only", async () => {
  reset(Response.json([{ ...link, file_type: "pdf", file_path: "catalogues/example.pdf" }]), Response.json([{ id }]));
  const fields = form({ updated_at, file_type: "pdf", file_url: null, cover_path: "ignored", file_path: "ignored" });
  assert.equal((await saveCatalogue(fields)).success, true);
  const [, request] = environment.calls;
  assert.deepEqual(request.body, { brand_id: brand, title: "Product range", description: null, is_active: false });
});

test("publishes by version and deletes external links without deleting an object", async () => {
  reset(Response.json([{ id }]), Response.json([link]), Response.json([]), Response.json([link]), Response.json([{ id }]));
  assert.equal((await changeCatalogue({ ...version, intent: "visibility", is_active: true })).success, true);
  assert.match((await changeCatalogue({ ...version, intent: "delete" })).message, /has changed/);
  assert.equal((await changeCatalogue({ ...version, intent: "delete" })).success, true);

  const [publish] = environment.calls;
  const deletes = environment.calls.filter(request => request.method === "DELETE");
  assert.equal(deletes.length, 2);
  assert.equal(publish.method, "PATCH");
  assert.deepEqual(publish.body, { is_active: true });
  for (const request of deletes) {
    assert.equal(request.method, "DELETE");
    assert.equal(request.params.get("id"), `eq.${id}`);
    assert.equal(request.params.get("updated_at"), `eq.${updated_at}`);
  }
});

function request(body, origin = "http://localhost:3000", headers = {}) {
  return new Request("http://localhost:3000/admin/catalogues/save", {
    method: "POST", body, headers: { Origin: origin, ...headers }, duplex: "half",
  });
}

test("the save route and change action check authorization before touching data", async () => {
  reset();
  environment.authorized = false;
  assert.equal((await POST(request(form()))).status, 401);
  await assert.rejects(changeCatalogue({ ...version, intent: "delete" }), /Sign in required/);
  assert.equal(environment.calls.length, 0);
});

test("the save route rejects cross-origin submissions and oversized bodies", async () => {
  reset();
  assert.equal((await POST(request(form(), "http://other.example.test"))).status, 403);
  assert.equal((await POST(request(form(), undefined, { "Content-Length": String(catalogueBodyMaxBytes + 1) }))).status, 413);
  const oversized = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(catalogueBodyMaxBytes + 1));
      controller.close();
    },
  });
  assert.equal((await POST(request(oversized, undefined, { "Content-Type": "multipart/form-data; boundary=test" }))).status, 413);
  assert.equal(environment.calls.length, 0);
});

test("lists hidden and active catalogue records with escaped title or brand search and exact page counts", async () => {
  reset(Response.json([link, { ...link, is_active: false, cover_url: baseUrl, cover_path: "covers/example.webp" }], {
    status: 206, headers: { "Content-Range": "24-25/26" },
  }));
  const result = await getAdminCatalogues(environment.client, readFilters({ q: ' A,(B)" ', brand }, false), 2);
  assert.equal(result.total, 26);
  assert.deepEqual(result.entries.map(row => [row.is_active, row.cover_url]), [[true, null], [false, baseUrl]]);
  assert.equal("cover_path" in result.entries[1], false);
  const [request] = environment.calls;
  assert.equal(request.params.get("brand_id"), `eq.${brand}`);
  assert.equal(request.params.get("is_active"), null);
  assert.equal(request.params.get("matching_brand.name"), String.raw`imatch.A,\(B\)"`);
  assert.equal(request.params.get("or"), String.raw`(title.imatch."A,\\(B\\)\"",matching_brand.not.is.null)`);
  assert.equal(request.params.get("order"), "updated_at.desc,id.desc");
  assert.equal(request.params.get("limit"), "24");
  assert.equal(request.params.get("offset"), "24");
  assert.match(request.prefer, /count=exact/);
});

test("recovers the filtered count when the requested page is out of range", async () => {
  reset(Response.json({ code: "PGRST103" }, { status: 416 }),
    new Response(null, { status: 200, headers: { "Content-Range": "0-23/24" } }));
  assert.deepEqual(await getAdminCatalogues(environment.client, readFilters({ q: "Range", brand }, false), 2), {
    entries: [], total: 24,
  });
  const [list, count] = environment.calls;
  assert.equal(count.method, "HEAD");
  for (const param of ["brand_id", "matching_brand.name", "or"]) assert.equal(count.params.get(param), list.params.get(param));
  assert.equal(count.params.get("offset"), null);
  assert.match(count.prefer, /count=exact/);
});

function pdfText(padding = 0) {
  const header = "%PDF-1.4\n";
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 72 72] >>\nendobj\n",
  ];
  const body = header + objects.join("") + (padding ? `%${" ".repeat(padding)}\n` : "");
  const entries = objects.map((_, index) => {
    const offset = header.length + objects.slice(0, index).join("").length;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  }).join("");
  return `${body}xref\n0 4\n0000000000 65535 f \n${entries}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${body.length}\n%%EOF\n`;
}

const webpBytes = Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvA4AAEAfQqvrWo4CBiOh/AAA=", "base64");
const pdfFile = (text = pdfText()) => new File([text], "catalogue.pdf", { type: "application/pdf" });
const webpFile = (bytes = webpBytes) => new File([bytes], "image.webp", { type: "image/webp" });
const assetBase = "https://assets.example.test";
const previousMedia = {
  ...link, file_type: "pdf", file_path: "catalogues/20000000-0000-4000-8000-000000000001.pdf",
  cover_path: "covers/20000000-0000-4000-8000-000000000002.webp",
};
previousMedia.file_url = `${assetBase}/${previousMedia.file_path}`;
previousMedia.cover_url = `${assetBase}/${previousMedia.cover_path}`;

function storageFixture(t, { initial = {}, failPut = () => false } = {}) {
  const objects = new Map(Object.entries(initial));
  Object.assign(process.env, {
    R2_ACCOUNT_ID: "1".repeat(32), R2_BUCKET_NAME: "catalogue-test-bucket", R2_S3_ENDPOINT: "",
    R2_ACCESS_KEY_ID: "test-access-key", R2_SECRET_ACCESS_KEY: "test-secret-key", R2_PUBLIC_BASE_URL: assetBase,
  });
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    assert.equal(url.hostname, `${"1".repeat(32)}.r2.cloudflarestorage.com`);
    assert.match(request.headers.get("authorization"), /^AWS4-HMAC-SHA256 /);
    const key = url.pathname.replace(/^\/catalogue-test-bucket\//, "");
    assert.match(key, /^(?:catalogues|covers)\//);
    environment.timeline.push(`R2 ${request.method} ${key}`);
    if (request.method === "PUT") {
      objects.set(key, { contentType: request.headers.get("content-type"), bytes: await request.arrayBuffer() });
      return new Response(null, { status: failPut(key) ? 403 : 200 });
    }
    assert.equal(request.method, "DELETE");
    objects.delete(key);
    return new Response(null, { status: 204 });
  });
  return objects;
}

test("validates PDF and WebP bytes, MIME types, dimensions, and size before upload", async t => {
  reset();
  const objects = storageFixture(t);
  const oversizedDimensions = Buffer.from(webpBytes);
  oversizedDimensions.writeUInt32LE((oversizedDimensions.readUInt32LE(21) & ~0x3fff) | 1400, 21);
  const rejected = [
    { file_type: "pdf", file_url: null, media_file: pdfFile("<html>bad</html>") },
    { file_type: "pdf", file_url: null, media_file: pdfFile(pdfText().replace(/startxref\n\d+/, "startxref\n10")) },
    { file_type: "pdf", file_url: null, media_file: webpFile() },
    { file_type: "pdf", file_url: null, media_file: pdfFile(new Uint8Array(cataloguePdfMaxBytes + 1)) },
    { file_type: "image", file_url: null, media_file: webpFile(oversizedDimensions) },
    { file_type: "image", file_url: null, media_file: webpFile(new Uint8Array(350_001)) },
    { file_type: "image", file_url: null, media_file: webpFile(pdfText()) },
    { cover_file: webpFile(new Uint8Array(150_001)) },
    { cover_file: webpFile(oversizedDimensions) },
    { cover_file: webpFile(), remove_cover: "yes" },
  ];
  for (const fields of rejected) assert.equal((await saveCatalogue(form(fields))).success, undefined);
  assert.match((await saveCatalogue(form(rejected[3]))).message, /larger file/);
  assert.equal(objects.size, 0);
  assert.deepEqual(environment.timeline, []);
});

test("saves a PDF larger than the Server Action limit and a cover through multipart", async t => {
  reset(Response.json([{ id }]));
  const objects = storageFixture(t);
  const pdf = pdfFile(pdfText(1_200_000));
  const response = await POST(request(form({ file_type: "pdf", file_url: null, media_file: pdf, cover_file: webpFile() })));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).success, true);
  const [{ body }] = environment.calls;
  assert.equal(body.file_type, "pdf");
  assert.match(body.file_path, /^catalogues\/[a-f0-9-]+\.pdf$/);
  assert.match(body.cover_path, /^covers\/[a-f0-9-]+\.webp$/);
  assert.equal(body.file_url, `${assetBase}/${body.file_path}`);
  assert.equal(body.cover_url, `${assetBase}/${body.cover_path}`);
  assert.deepEqual(objects.get(body.file_path), { contentType: "application/pdf", bytes: await pdf.arrayBuffer() });
  assert.deepEqual(objects.get(body.cover_path), { contentType: "image/webp", bytes: await webpFile().arrayBuffer() });
  assert.deepEqual(environment.timeline, [`R2 PUT ${body.file_path}`, `R2 PUT ${body.cover_path}`, "DB POST"]);
});

function count(total = 0) {
  return new Response(null, { headers: { "Content-Range": `*/${total}` } });
}

test("switches PDF to image, removes the cover, and preserves an old document with a shared URL", async t => {
  reset(Response.json([previousMedia]), Response.json([{ id }]), count(), count(1), count(), count(), count(), count());
  const objects = storageFixture(t, { initial: { [previousMedia.file_path]: {}, [previousMedia.cover_path]: {} } });
  const result = await saveCatalogue(form({
    updated_at, file_type: "image", file_url: null, media_file: webpFile(), remove_cover: "yes",
  }));
  assert.equal(result.success, true);
  assert.equal(result.warning, undefined);
  const [, mutation] = environment.calls;
  assert.match(mutation.body.file_path, /^catalogues\/[a-f0-9-]+\.webp$/);
  assert.equal(mutation.body.cover_path, null);
  assert.equal(mutation.body.cover_url, null);
  assert.ok(objects.has(mutation.body.file_path));
  assert.ok(objects.has(previousMedia.file_path));
  assert.equal(objects.has(previousMedia.cover_path), false);
  assert.ok(environment.timeline.indexOf("DB PATCH") < environment.timeline.indexOf(`R2 DELETE ${previousMedia.cover_path}`));
  assert.ok(environment.calls.some(entry => entry.params.get("file_url") ===
    String.raw`match.^https://assets\.example\.test/catalogues/20000000-0000-4000-8000-000000000001\.pdf([?#]|$)`));
});

test("prevents reattaching owned R2 media as a new external link, including URL fragments", async t => {
  reset(Response.json([previousMedia]));
  storageFixture(t);
  const result = await saveCatalogue(form({ updated_at, file_url: `${previousMedia.file_url}#page=2` }));
  assert.match(result.message, /outside the app’s managed/);
  assert.deepEqual(environment.timeline, ["DB GET"]);
});

test("switches stored media to an external link and leaves a shared cover attached", async t => {
  reset(Response.json([previousMedia]), Response.json([{ id }]), count(), count(), count());
  const objects = storageFixture(t, { initial: { [previousMedia.file_path]: {}, [previousMedia.cover_path]: {} } });
  assert.equal((await saveCatalogue(form({ updated_at }))).success, true);
  const [, mutation] = environment.calls;
  assert.equal(mutation.body.file_type, "link");
  assert.equal(mutation.body.file_url, baseUrl);
  assert.equal(mutation.body.file_path, null);
  assert.equal("cover_path" in mutation.body, false);
  assert.equal(objects.has(previousMedia.file_path), false);
  assert.ok(objects.has(previousMedia.cover_path));
});

test("discards newly uploaded objects after a rejected save or partially failed upload", async t => {
  reset(Response.json({ code: "42501" }, { status: 403 }));
  const fields = form({ file_type: "pdf", file_url: null, media_file: pdfFile(), cover_file: webpFile() });
  const objects = storageFixture(t);
  assert.equal((await saveCatalogue(fields)).success, undefined);
  assert.equal(objects.size, 0);
  assert.equal(environment.timeline.findIndex(item => item.startsWith("R2 DELETE")), 3);

  reset();
  const partial = storageFixture(t, { failPut: key => key.startsWith("covers/") });
  assert.match((await saveCatalogue(fields)).message, /upload failed/);
  assert.equal(environment.calls.length, 0);
  assert.equal(partial.size, 0);
});

test("keeps new objects when the database might have committed despite an unknown response", async t => {
  reset(Response.json({ code: "40003" }, { status: 500 }));
  const objects = storageFixture(t);
  t.mock.method(console, "error", () => undefined);
  const result = await saveCatalogue(form({ file_type: "image", file_url: null, media_file: webpFile() }));
  assert.equal(result.success, undefined);
  assert.match(result.warning, /kept/);
  assert.equal(objects.size, 1);
});

test("deletes stored media after a version-matched deletion and never after a stale deletion", async t => {
  reset(Response.json([previousMedia]), Response.json([]), Response.json([previousMedia]), Response.json([{ id }]),
    count(), count(), count(), count(), count(), count());
  const objects = storageFixture(t, { initial: { [previousMedia.file_path]: {}, [previousMedia.cover_path]: {} } });
  const target = { ...version, intent: "delete", file_path: "products/arbitrary.webp" };
  assert.equal((await changeCatalogue(target)).success, undefined);
  assert.equal(objects.size, 2);
  assert.equal((await changeCatalogue(target)).success, true);
  assert.equal(objects.size, 0);
  assert.ok(environment.calls.filter(entry => entry.method === "DELETE").every(entry => entry.params.get("updated_at") === `eq.${updated_at}`));
  const firstCleanup = environment.timeline.findIndex(item => item.startsWith("R2 DELETE"));
  assert.ok(environment.timeline.lastIndexOf("DB DELETE") < firstCleanup);
});
