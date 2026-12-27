// Real browser (Chromium) admin sign-in, protected route, and sign-out verification against rahul-agencies-test.
// Usage: node tests/admin-auth-real.mjs <playwright-core-temp-prefix>
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { assertIsolatedTestEnvironment } from "./helpers/env-guard.mjs";

const pwPrefix = process.argv[2];
if (!pwPrefix) {
  throw new Error("Pass the temporary playwright-core prefix directory.");
}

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

const testEnv = loadTestEnv();
assertIsolatedTestEnvironment(testEnv, { requireR2Credentials: false });

const PORT = 3100;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME_PATH = resolve(
  process.env.LOCALAPPDATA ?? "",
  "ms-playwright",
  "chromium-1223",
  "chrome-win64",
  "chrome.exe"
);

if (!process.argv.includes("--skip-build")) {
  execFileSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
    env: { ...process.env, ...testEnv },
    stdio: "inherit",
  });
}

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
  env: { ...process.env, ...testEnv },
  stdio: ["ignore", "pipe", "pipe"],
});

const require = createRequire(resolve(pwPrefix, "package.json"));
const { chromium } = require("playwright-core");
let browser;

try {
  const deadline = Date.now() + 30_000;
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
    await new Promise((r) => setTimeout(r, 300));
  }
  assert.ok(ready, "Next.js test server did not become ready on port 3100");

  // 1. Unauthenticated protected routes redirect to /admin/login with no-store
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
    assert.equal(res.status, 307, `${path} should redirect when unauthenticated`);
    assert.match(res.headers.get("location") ?? "", /\/admin\/login/);
    assert.match(res.headers.get("cache-control") ?? "", /no-store/);
  }
  console.log("1. Unauthenticated /admin/* routes redirect to /admin/login with no-store.");

  browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });

  // 2. Non-admin sign-in rejected in real browser
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${BASE}/admin/login`);
    await page.getByLabel(/email/i).fill(testEnv.TEST_USER_EMAIL);
    await page.getByLabel(/password/i).fill(testEnv.TEST_USER_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.getByText(/unable to sign in/i).waitFor({ timeout: 10_000 });
    assert.match(page.url(), /\/admin\/login/);
    const cookies = await context.cookies();
    assert.equal(cookies.filter((c) => c.name.startsWith("sb-")).length, 0, "Non-admin must receive no Supabase cookies");
    await context.close();
  }
  console.log("2. Non-admin sign-in rejected with generic error and no session cookies.");

  // 3. Invalid password for admin rejected
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${BASE}/admin/login`);
    await page.getByLabel(/email/i).fill(testEnv.ADMIN_EMAIL);
    await page.getByLabel(/password/i).fill("WrongPassword!123");
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.getByText(/unable to sign in/i).waitFor({ timeout: 10_000 });
    assert.match(page.url(), /\/admin\/login/);
    const cookies = await context.cookies();
    assert.equal(cookies.filter((c) => c.name.startsWith("sb-")).length, 0, "Wrong password must receive no Supabase cookies");
    await context.close();
  }
  console.log("3. Invalid admin password rejected with generic error and no session cookies.");

  // 4. Valid admin sign-in, protected routes, Cache-Control, and sign-out
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${BASE}/admin/login`);
    await page.getByLabel(/email/i).fill(testEnv.ADMIN_EMAIL);
    await page.getByLabel(/password/i).fill(testEnv.TEST_ADMIN_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.waitForURL(`${BASE}/admin`, { timeout: 15_000 });

    const cookies = await context.cookies();
    assert.ok(cookies.some((c) => c.name.startsWith("sb-")), "Valid admin must receive Supabase session cookie");

    for (const path of protectedRoutes) {
      const response = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200, `Authenticated ${path} should return 200`);
      const cc = response?.headers()["cache-control"] ?? "";
      assert.match(cc, /private/i, `${path} should include private Cache-Control`);
      assert.match(cc, /no-store/i, `${path} should include no-store Cache-Control`);
    }

    // Check Overview real counts (36 categories, 42 brands)
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    const bodyText = await page.locator("body").innerText();
    assert.match(bodyText, /\b36\b/, "Admin overview should show 36 categories");
    assert.match(bodyText, /\b42\b/, "Admin overview should show 42 brands");

    // Authenticated /admin/login redirects to /admin
    await page.goto(`${BASE}/admin/login`, { waitUntil: "domcontentloaded" });
    assert.equal(page.url(), `${BASE}/admin`);

    // Sign out
    await page.getByRole("button", { name: /sign out/i }).click();
    await page.waitForURL(`${BASE}/admin/login`, { timeout: 15_000 });

    // Direct access to /admin after sign-out redirects back to /admin/login
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    assert.match(page.url(), /\/admin\/login/);
    await context.close();
  }
  console.log("4. Valid admin sign-in, all /admin/* routes (200, private/no-store), /admin/login redirect, and sign-out passed.");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
