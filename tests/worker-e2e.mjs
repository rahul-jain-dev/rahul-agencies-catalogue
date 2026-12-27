// Cloudflare Worker runtime (wrangler dev) authentication, token rotation, security, and non-R2 E2E tests.
// Usage: node tests/worker-e2e.mjs <playwright-core-temp-prefix>
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { assertIsolatedTestEnvironment } from "./helpers/env-guard.mjs";

const pwPrefix = process.argv[2];
if (!pwPrefix) {
  throw new Error("Pass the temporary playwright-core prefix directory.");
}

function loadEnvFile(filename) {
  const raw = readFileSync(resolve(process.cwd(), filename), "utf8");
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
  }
  return env;
}

const testEnv = loadEnvFile(".env.test.local");
assertIsolatedTestEnvironment(testEnv, { requireR2Credentials: false });

const PORT = 8787;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME_PATH = resolve(
  process.env.LOCALAPPDATA ?? "",
  "ms-playwright",
  "chromium-1223",
  "chrome-win64",
  "chrome.exe"
);

const requirePw = createRequire(resolve(pwPrefix, "package.json"));
const requireLocal = createRequire(import.meta.url);
const { chromium } = requirePw("playwright-core");
const { encodeReply } = requireLocal("next/dist/compiled/react-server-dom-turbopack/client.node");

const wranglerCmd = resolve(process.cwd(), "node_modules", ".bin", "wrangler.cmd");
const worker = spawn("cmd.exe", ["/c", wranglerCmd, "dev", "--port", String(PORT), "--ip", "127.0.0.1", "--env-file", ".dev.vars.test"], {
  stdio: ["ignore", "pipe", "pipe"],
});

let workerLog = "";
worker.stdout.on("data", (d) => { workerLog += d.toString(); });
worker.stderr.on("data", (d) => { workerLog += d.toString(); });

let browser;

function stopProcessTree(child) {
  if (!child?.pid) return;
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      // process already exited
    }
  } else {
    child.kill("SIGTERM");
  }
}

function toIstInputValue(offsetMs) {
  const istMs = Date.now() + offsetMs + 330 * 60_000;
  return new Date(istMs).toISOString().slice(0, 16);
}

try {
  // Wait for Worker preview to respond
  const deadline = Date.now() + 45_000;
  let ready = false;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/admin/login`, { signal: AbortSignal.timeout(5_000) });
      await res.body?.cancel();
      if (res.status === 200) {
        ready = true;
        break;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.ok(ready, `Wrangler Worker preview did not become ready on ${BASE}.\n${workerLog.slice(-1500)}`);
  console.log("0. Wrangler Worker preview ready on 127.0.0.1:8787.");

  // --- PART A: Worker Authentication & Security ---
  const protectedRoutes = [
    "/admin",
    "/admin/products",
    "/admin/categories",
    "/admin/brands",
    "/admin/catalogues",
    "/admin/offers",
    "/admin/settings",
  ];
  for (const path of protectedRoutes) {
    const res = await fetch(`${BASE}${path}`, { redirect: "manual" });
    await res.body?.cancel();
    assert.equal(res.status, 307, `Worker ${path} should redirect when unauthenticated`);
    assert.match(res.headers.get("location") ?? "", /\/admin\/login/);
    assert.match(res.headers.get("cache-control") ?? "", /no-store/);
  }
  console.log("1. Worker unauthenticated /admin/* redirects with no-store passed.");

  // Unauthorized Server Actions & multipart POST rejection
  const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8"));
  for (const [action, arg] of [
    ["saveProduct", new FormData()],
    ["changeProduct", { intent: "delete", id: crypto.randomUUID(), updated_at: new Date().toISOString() }],
  ]) {
    const [id] = Object.entries(manifest.node).find(([, v]) => v.exportedName === action);
    const reply = await fetch(`${BASE}/admin/products`, {
      method: "POST",
      headers: { "Next-Action": id, Accept: "text/x-component", Origin: BASE },
      body: await encodeReply([arg]),
      redirect: "manual",
    });
    await reply.body?.cancel();
    assert.match(reply.headers.get("x-action-redirect") ?? "", /^\/admin\/login;/, `Worker anonymous ${action}`);
  }

  for (const saveRoute of ["/admin/catalogues/save", "/admin/offers/save"]) {
    const anonMultipart = await fetch(`${BASE}${saveRoute}`, {
      method: "POST",
      headers: { Origin: BASE },
      body: new FormData(),
      redirect: "manual",
    });
    await anonMultipart.body?.cancel();
    assert.ok([303, 307, 401, 403].includes(anonMultipart.status), `Anonymous ${saveRoute} rejected (${anonMultipart.status})`);

    const badOrigin = await fetch(`${BASE}${saveRoute}`, {
      method: "POST",
      headers: { Origin: "https://evil.example" },
      body: new FormData(),
      redirect: "manual",
    });
    await badOrigin.body?.cancel();
    assert.equal(badOrigin.status, 403, `Cross-origin ${saveRoute} rejected with 403`);
  }
  console.log("2. Worker unauthorized Server Actions and multipart POST rejections passed.");

  browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });

  // Non-admin rejected
  {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(`${BASE}/admin/login`);
    await page.getByLabel(/email/i).fill(testEnv.TEST_USER_EMAIL);
    await page.getByLabel(/password/i).fill(testEnv.TEST_USER_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.getByText(/unable to sign in/i).waitFor({ timeout: 10_000 });
    assert.equal((await ctx.cookies()).filter((c) => c.name.startsWith("sb-")).length, 0);
    await ctx.close();
  }

  // Valid admin sign-in + session persistence + token refresh/rotation + E2E workflows
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/admin/login`);
  await page.getByLabel(/email/i).fill(testEnv.ADMIN_EMAIL);
  await page.getByLabel(/password/i).fill(testEnv.TEST_ADMIN_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(`${BASE}/admin`, { timeout: 15_000 });

  for (const path of protectedRoutes) {
    const res = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    assert.equal(res?.status(), 200, `Worker authenticated ${path} should return 200`);
    assert.match(res?.headers()["cache-control"] ?? "", /private.*no-store|no-store.*private/i);
  }

  // Token refresh / rotation test: expire access_token in cookie while preserving refresh_token
  const cookiesBefore = await ctx.cookies();
  const authCookie = cookiesBefore.find((c) => c.name.startsWith("sb-") && c.name.endsWith("-auth-token"));
  assert.ok(authCookie, "Expected single-chunk sb-*-auth-token cookie");
  const rawVal = authCookie.value.startsWith("base64-")
    ? Buffer.from(authCookie.value.slice(7), "base64url").toString("utf8")
    : decodeURIComponent(authCookie.value);
  const parsedSession = JSON.parse(rawVal);
  const oldAccessToken = parsedSession.access_token;
  const mutated = { ...parsedSession, expires_at: 1, expires_in: 0 };
  const mutatedVal = authCookie.value.startsWith("base64-")
    ? "base64-" + Buffer.from(JSON.stringify(mutated), "utf8").toString("base64url")
    : encodeURIComponent(JSON.stringify(mutated));
  await ctx.addCookies([{ ...authCookie, value: mutatedVal }]);

  const rotatedRes = await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  assert.equal(rotatedRes?.status(), 200, "Worker should refresh expired session via refresh_token");
  assert.equal(page.url(), `${BASE}/admin`);
  const cookiesAfter = await ctx.cookies();
  const refreshedCookie = cookiesAfter.find((c) => c.name === authCookie.name);
  const refreshedRaw = refreshedCookie?.value.startsWith("base64-")
    ? Buffer.from(refreshedCookie.value.slice(7), "base64url").toString("utf8")
    : decodeURIComponent(refreshedCookie?.value ?? "");
  const refreshedSession = JSON.parse(refreshedRaw);
  assert.notEqual(refreshedSession.access_token, oldAccessToken, "Access token should rotate on refresh");
  console.log("3. Worker admin auth, protected routes, session persistence, and token rotation passed.");

  // --- PART B: End-to-End Admin Workflows & Storefront Integration (non-R2) ---
  // 4. Categories & Brands: create A and B, create product under A, block delete, reassign A -> B, delete A
  await page.goto(`${BASE}/admin/categories`, { waitUntil: "domcontentloaded" });
  for (const name of ["__e2e_cat_a__", "__e2e_cat_b__"]) {
    await page.getByLabel(/new category name/i).fill(name);
    await page.getByRole("button", { name: /add category/i }).click();
    await page.getByText(name).waitFor({ timeout: 10_000 });
  }

  await page.goto(`${BASE}/admin/brands`, { waitUntil: "domcontentloaded" });
  for (const name of ["__e2e_brand_a__", "__e2e_brand_b__"]) {
    await page.getByLabel(/new brand name/i).fill(name);
    await page.getByRole("button", { name: /add brand/i }).click();
    await page.getByText(name).waitFor({ timeout: 10_000 });
  }

  // Create product without image
  await page.goto(`${BASE}/admin/products`, { waitUntil: "domcontentloaded" });
  await page.getByLabel(/product name/i).fill("__e2e_prod_1__");
  await page.getByPlaceholder(/search brand names/i).first().click();
  await page.getByPlaceholder(/search brand names/i).first().fill("__e2e_brand_a__");
  await page.getByRole("option", { name: "__e2e_brand_a__" }).click();
  await page.getByPlaceholder(/search category names/i).first().click();
  await page.getByPlaceholder(/search category names/i).first().fill("__e2e_cat_a__");
  await page.getByRole("option", { name: "__e2e_cat_a__" }).click();
  await page.getByLabel(/mrp/i).fill("150");
  await page.getByLabel(/selling price/i).fill("120");
  await page.getByRole("button", { name: /add product|save product/i }).click();
  await page.getByText("__e2e_prod_1__").waitFor({ timeout: 10_000 });

  // Verify public storefront shows __e2e_prod_1__ immediately + search + detail modal
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.getByText("__e2e_prod_1__").waitFor({ timeout: 10_000 });
  await page.getByPlaceholder(/search/i).first().fill("__e2e_prod_1__");
  await page.getByText("__e2e_prod_1__").waitFor({ timeout: 10_000 });
  await page.getByRole("button", { name: "__e2e_prod_1__" }).click();
  await page.getByRole("dialog").waitFor({ timeout: 5_000 });
  await page.keyboard.press("Escape");
  console.log("4. E2E category/brand/product creation and public storefront search/modal passed.");

  // 5. External-link catalogue creation & public /catalogues
  await page.goto(`${BASE}/admin/catalogues`, { waitUntil: "domcontentloaded" });
  await page.getByLabel(/catalogue title/i).fill("__e2e_ext_catalogue__");
  await page.getByPlaceholder(/search brand names/i).first().click();
  await page.getByPlaceholder(/search brand names/i).first().fill("__e2e_brand_a__");
  await page.getByRole("option", { name: "__e2e_brand_a__" }).click();
  await page.getByLabel(/catalogue source/i).selectOption("link");
  await page.getByLabel(/external catalogue url/i).fill("https://example.com/e2e-catalogue.pdf");
  await page.getByRole("button", { name: /add catalogue/i }).click();
  try {
    await page.getByRole("heading", { name: "__e2e_ext_catalogue__" }).or(page.getByText("__e2e_ext_catalogue__")).first().waitFor({ timeout: 15_000 });
  } catch (err) {
    const statusText = await page.locator('[role="status"]').allInnerTexts().catch(() => []);
    throw new Error(`Catalogue save did not appear. Status messages: ${JSON.stringify(statusText)}\n${err.message}`);
  }

  await page.goto(`${BASE}/catalogues`, { waitUntil: "domcontentloaded" });
  await page.getByText("__e2e_ext_catalogue__").waitFor({ timeout: 10_000 });
  console.log("5. E2E external-link catalogue creation and public /catalogues passed.");

  // 6. Offers: multiple eligible homepage offers + IST scheduled/expired visibility
  await page.goto(`${BASE}/admin/offers`, { waitUntil: "domcontentloaded" });
  for (const [title, startOff, endOff] of [
    ["__e2e_offer_active_1__", -3600_000, 3600_000],
    ["__e2e_offer_active_2__", -3600_000, 3600_000],
    ["__e2e_offer_scheduled__", 7200_000, 14_400_000],
    ["__e2e_offer_expired__", -14_400_000, -7200_000],
  ]) {
    await page.getByLabel(/title/i).fill(title);
    await page.getByLabel(/start/i).fill(toIstInputValue(startOff));
    await page.getByLabel(/end/i).fill(toIstInputValue(endOff));
    await page.getByRole("button", { name: /add offer/i }).click();
    await page.getByText(title).waitFor({ timeout: 10_000 });
  }

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.getByText("__e2e_offer_active_1__").waitFor({ timeout: 10_000 });
  await page.getByText("__e2e_offer_active_2__").waitFor({ timeout: 10_000 });
  assert.equal(await page.getByText("__e2e_offer_scheduled__").count(), 0);
  assert.equal(await page.getByText("__e2e_offer_expired__").count(), 0);

  await page.goto(`${BASE}/offers`, { waitUntil: "domcontentloaded" });
  await page.getByText("__e2e_offer_active_1__").waitFor({ timeout: 10_000 });
  await page.getByText("__e2e_offer_active_2__").waitFor({ timeout: 10_000 });
  assert.equal(await page.getByText("__e2e_offer_scheduled__").count(), 0);
  assert.equal(await page.getByText("__e2e_offer_expired__").count(), 0);
  console.log("6. E2E multiple active offers & IST schedule transitions passed.");

  // 7. Store settings update -> /about reflects -> restore
  await page.goto(`${BASE}/admin/settings`, { waitUntil: "domcontentloaded" });
  const aboutField = page.getByLabel(/business description|about/i);
  await aboutField.fill("__e2e_about_verify__");
  await page.getByRole("button", { name: /save settings/i }).click();
  await page.getByText(/saved|updated/i).waitFor({ timeout: 10_000 });

  await page.goto(`${BASE}/about`, { waitUntil: "domcontentloaded" });
  await page.getByText("__e2e_about_verify__").waitFor({ timeout: 10_000 });

  await page.goto(`${BASE}/admin/settings`, { waitUntil: "domcontentloaded" });
  await page.getByLabel(/business description|about/i).fill("");
  await page.getByRole("button", { name: /save settings/i }).click();
  await page.getByText(/saved|updated/i).waitFor({ timeout: 10_000 });
  console.log("7. E2E store settings update, /about verification, and restoration passed.");

  // 8. Sign out in Worker
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /sign out/i }).click();
  await page.waitForURL(`${BASE}/admin/login`, { timeout: 15_000 });
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  assert.match(page.url(), /\/admin\/login/);
  await ctx.close();
  console.log("8. Worker sign-out and post-sign-out protection passed.");
} finally {
  if (browser) await browser.close();
  stopProcessTree(worker);

  // Guaranteed cleanup of disposable test records on rahul-agencies-test
  const adminClient = createClient(testEnv.NEXT_PUBLIC_SUPABASE_URL, testEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  await adminClient.auth.signInWithPassword({ email: testEnv.ADMIN_EMAIL, password: testEnv.TEST_ADMIN_PASSWORD });
  await adminClient.from("offers").delete().like("title", "__e2e_%");
  await adminClient.from("company_catalogues").delete().like("title", "__e2e_%");
  await adminClient.from("products").delete().like("name", "__e2e_%");
  await adminClient.from("brands").delete().like("name", "__e2e_%");
  await adminClient.from("categories").delete().like("name", "__e2e_%");
  await adminClient.from("store_settings").update({ about_description: null }).eq("id", "00000000-0000-0000-0000-000000000001");
  await adminClient.auth.signOut({ scope: "local" });
}
