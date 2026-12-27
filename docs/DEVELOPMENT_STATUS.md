# Phase 9B.4 — Cloudflare Worker Runtime and End-to-End Integration Testing (Non-R2 Complete)

Cloudflare Worker preview (`wrangler dev` via OpenNext) and end-to-end non-R2 workflows were verified against isolated `rahul-agencies-test` (`bjaoiwzjwralktrncked`), with `.env.local`, `rahul-agencies-catalogue` (`xfwsppmicankbaclrxnj`), and `rahul-agencies-media-dev` preserved:

1. **Checkpoint & CI**:
   - Committed and pushed Phase 9B.2/9B.3 checkpoint `44975da` (`test: verify isolated authentication and database security`); GitHub Actions CI run `52151670298` passed (`lint`, `typecheck`, `build`, `build:worker`).

2. **Confirmed Worker runtime defect & fix (`src/lib/auth/origin.ts`)**:
   - **Defect**: `wrangler dev` injects `x-forwarded-proto: https` on local `http://127.0.0.1:8787`, causing the previous `origin !== ${protocol}://${host}` check in `src/app/admin/catalogues/save/route.ts` and `src/app/admin/offers/save/route.ts` to reject valid same-origin saves with `403`.
   - **Fix**: Extracted `isSameOriginRequest` (`src/lib/auth/origin.ts`) to allow loopback HTTP when `request.url` is `http:` while strictly rejecting cross-origin requests, missing/malformed origins, and spoofed `x-forwarded-host`/`x-forwarded-proto` headers.
   - **Regression tests (`tests/origin-csrf.test.mjs`)**: Verified valid local Worker same-origin, valid production HTTPS (direct and TLS-proxied), cross-origin, missing/malformed origin, and spoofed forwarded header rejections.

3. **Successful Cloudflare Worker workflows (`tests/worker-e2e.mjs`)**:
   - `0`: Wrangler Worker preview ready on `127.0.0.1:8787` using `.dev.vars.test`.
   - `1`: Unauthenticated `/admin/*` routes redirect (`307`) to `/admin/login` with `Cache-Control: no-store`.
   - `2`: Unauthorized Server Actions (`saveProduct`, `changeProduct`) and multipart POSTs (`/admin/catalogues/save`, `/admin/offers/save`, including cross-origin `403`) rejected.
   - `3`: Worker admin sign-in, all 7 `/admin/*` routes (`200`, `private, no-store`), session persistence, and real access-token refresh/rotation passed.
   - `4`: E2E category, brand, and product creation and public storefront search/modal passed.
   - `5`: E2E external-link catalogue creation and public `/catalogues` verification passed.
   - `6`: E2E multiple active homepage offers and IST scheduled/expired visibility passed.
   - `7`: E2E store settings update, `/about` reflection, and restoration passed.
   - `8`: Worker sign-out and post-sign-out route protection passed.
   - Updated `tests/worker-e2e.mjs` with cross-platform test-owned process-tree cleanup (`taskkill /PID ... /T /F` on Windows, `SIGTERM` elsewhere).
   - Verified `rahul-agencies-test` returned to clean seed state (`36` categories, `42` brands, `1` `store_settings` with `about_description: null`, `0` products/catalogues/offers).

4. **Final delivery verification & pending items**:
   - **Hardened Worker origin validation & process cleanup (PASSED)**: Rebuilt Worker with `4954415` (`isSameOriginRequest` + `stopProcessTree`) and re-ran `tests/worker-e2e.mjs` against live `wrangler dev` on `127.0.0.1:8787`; all 8 workflows passed and the test-owned Worker process tree terminated cleanly in 47s (exit `0`).
   - **Production readiness**: Added static favicon [icon.svg](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/app/icon.svg) and [DEPLOYMENT_CHECKLIST.md](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/docs/DEPLOYMENT_CHECKLIST.md).
   - **R2 media E2E (BLOCKED on manual credentials)**: Bucket-scoped R2 S3 credentials (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) for `rahul-agencies-media-test` are still placeholders in `.env.test.local` and `.dev.vars.test`. Product image upload/replacement/deletion, `10 MiB` catalogue PDF + image + cover replacement/removal/source switching, offer poster upload/replacement/deletion, and CORS download verification remain pending until those credentials are provided.
   - **Physical-device testing (DEFERRED to manual acceptance)**: Mobile camera/gallery uploads and physical-device responsive layout verification remain for manual phone/desktop acceptance.

# Phase 9B.3 — Real-session Authentication and RLS Testing

Real-session integration checks executed against isolated Supabase project `rahul-agencies-test` (`bjaoiwzjwralktrncked`) with no changes to application code, `rahul-agencies-catalogue` (`xfwsppmicankbaclrxnj`), or `rahul-agencies-media-dev`:

1. **Environment isolation guard (`tests/helpers/env-guard.mjs`, `tests/env-guard.test.mjs`)**:
   - `assertIsolatedTestEnvironment` verifies `NEXT_PUBLIC_SUPABASE_URL`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL`, `ADMIN_EMAIL`, and `ADMIN_USER_ID` target only the isolated test resources and rejects development identifiers (`xfwsppmicankbaclrxnj`, `rahul-agencies-media-dev`).
   - `node --test tests/env-guard.test.mjs`: `4/4` passed.

2. **Real-session Supabase RLS & CRUD (`tests/rls-real-session.mjs`)**:
   - Verified anonymous, authenticated non-admin (`test-user@example.com`), and authenticated administrator (`test-admin@example.com`) sessions via `signInWithPassword`.
   - Verified public read access to seeded `categories` (`36`), `brands` (`42`), `store_settings` (`1`, `Rahul Agencies`), and `get_distinct_categories` / `get_distinct_brands` RPCs, plus rejection of `catalogue_private.admin_config` reads by anon/non-admin.
   - Verified unauthorized `insert`/`update`/`delete` rejections for anon and non-admin across `categories`, `brands`, `products`, `company_catalogues`, `offers`, and `store_settings`.
   - Verified authorized admin CRUD across `categories`, `brands`, `products`, `company_catalogues`, `offers`, and `store_settings`.
   - Verified visibility rules: admin sees hidden catalogues and inactive/scheduled/expired offers; anon and non-admin see only active catalogues and currently active offers (`starts_at <= now <= ends_at`).
   - Cleaned up all disposable test rows and restored `store_settings` (`36` categories, `42` brands, `0` products/catalogues/offers).

3. **Real-browser Next.js admin auth & protected routes (`tests/admin-auth-real.mjs`)**:
   - Executed headless Chromium (`chromium-1223`) against `next start` on `127.0.0.1:3100` using `.env.test.local` (leaving `.env.local` and `supabase/.temp/project-ref` untouched).
   - Verified unauthenticated `GET` to `/admin`, `/admin/products`, `/admin/categories`, `/admin/brands`, `/admin/catalogues`, `/admin/offers`, and `/admin/settings` all redirect (`307`) to `/admin/login` with `Cache-Control: no-store`.
   - Verified non-admin and invalid-password sign-in attempts return the generic rejection with zero `sb-*` session cookies.
   - Verified valid test-admin sign-in sets session cookies, all 7 `/admin/*` routes return `200` with `Cache-Control: private, no-store`, `/admin` renders seeded `36`/`42` counts, authenticated `/admin/login` redirects to `/admin`, and `signOutAdmin` revokes access so `/admin` redirects back to `/admin/login`.

4. **Remaining limitations (deferred to Phase 9B.4)**:
   - Bucket-scoped R2 S3 credentials (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) for `rahul-agencies-media-test` require manual creation in Cloudflare Dashboard and entry into `.env.test.local` and `.dev.vars.test`.
   - End-to-end R2 media upload/replacement/deletion and `npm run preview:worker` (OpenNext Worker runtime cookie rotation and `10 MB` PDF / `350 KB` offer poster uploads) are deferred to Phase 9B.4.

# Phase 9B.2 — Isolated Integration Environment Provisioning

- Provisioned isolated Supabase project `rahul-agencies-test` (`bjaoiwzjwralktrncked`, `ap-south-1`, Free plan) and applied canonical migrations `20261224000100_foundation.sql`, `20261224000200_queries.sql`, and `20261224000300_seed.sql` in timestamp order.
- Verified `36` categories, `42` brands, `1` `store_settings` row, `rls_enabled = true` on all 7 tables, and all 12 RLS policies.
- Disabled public Auth signup (`auth.enable_signup = false`), created confirmed test admin and non-admin Auth users, and provisioned `catalogue_private.admin_config` exclusively for the test administrator.
- Provisioned isolated R2 bucket `rahul-agencies-media-test` (`APAC`, `Standard`), enabled test-only `r2.dev` public access and CORS, and verified disposable object upload/retrieval/deletion via Wrangler.
- Prepared ignored `.env.test.local` and `.dev.vars.test` while preserving `.env.local` and `supabase/.temp/project-ref` (`xfwsppmicankbaclrxnj`).

# Phase 9B.1 — Independent audit findings validation

Audit findings validated against repository files, installed `next@16.5.3` docs, and `.next` build manifests (no application code modified):

1. **Proxy registration — REJECTED (runtime Worker check retained)**:
   - Installed Next.js 16 documentation (`node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md` and `getting-started/proxy.md`) confirms `middleware` is deprecated in favor of `proxy.ts` exporting `proxy`.
   - `src/proxy.ts` exports `proxy` and `config = { matcher: ["/admin/:path*"] }`. Generated `.next/server/functions-config-manifest.json` registers `"/_middleware"` (`runtime: "nodejs"`) with matcher `"/admin/:path*"`, and `next build` reports `ƒ Proxy (Middleware)`.
   - OpenNext Worker runtime session-rotation compatibility still requires live Worker preview verification (`npm run preview:worker`).

2. **Authentication & sign-in CSRF — REJECTED (runtime Worker check retained)**:
   - `src/proxy.ts` refreshes cookies via `supabase.auth.getClaims()` and sets `Cache-Control: private, no-store, max-age=0`.
   - `src/lib/supabase/server.ts` (`createRequestSupabase`) stages cookies and commits them only after `signInAdmin` / `signOutAdmin` succeeds (`src/actions/admin-auth.ts`).
   - `src/lib/auth/admin.ts` (`requireAdmin`, `verifyAdmin`) independently calls `client.auth.getUser()` and checks UID, normalized email, confirmation, `!is_anonymous`, and ban status.
   - Next.js 16 Server Actions enforce built-in `Origin` vs `Host` CSRF checks; multipart `POST` routes (`/admin/catalogues/save`, `/admin/offers/save`) explicitly validate `origin === ${protocol}://${host}`. Additional sign-in origin validation is unnecessary.

3. **Offer caching — REJECTED as code defect (CDN config deferred to deployment)**:
   - `src/app/(storefront)/layout.tsx` sets `export const dynamic = "force-dynamic"`, `publicClient()` (`src/lib/storefront/data.ts`) uses `cache: "no-store"`, `/api/storefront` returns `Cache-Control: no-store`, and mutations revalidate `/` and `/offers`.
   - Server responses are always fresh; an already-open browser tab keeps its rendered DOM until navigation, search, or reload.
   - Production Cloudflare CDN rules must not override origin `Cache-Control` to cache HTML/RSC/API responses for `/`, `/offers`, or `/api/storefront`.

4. **Search semantics — REJECTED**:
   - `catalogueSearch` (`src/lib/storefront/query.ts`) and `titlePattern` (`src/lib/admin/offer-data.ts`) use PostgREST `imatch` (`~*` POSIX regex), not SQL `ILIKE`/`LIKE`. Existing regex metacharacter and PostgREST quote escaping is correct.

5. **Media security — CONFIRMED (documented boundary)**:
   - Hidden offers and catalogues are excluded by PostgreSQL RLS (`read_catalogues`, `read_offers`) and explicit server filters.
   - Public R2 URLs are unauthenticated public assets, not private or access-controlled.
   - `isCataloguePdf` (`src/lib/media/catalogue-media.ts`) and `isStillWebP` (`src/lib/media/webp.ts`) validate container/header/dimension/size structure, not full decoding or malware scanning.

6. **Isolated integration setup plan (for approval; no resources provisioned)**:
   - Create a separate isolated Supabase project (`rahul-agencies-test`) with public Auth signup disabled.
   - Apply `supabase/migrations/20261224000100_foundation.sql`, `20261224000200_queries.sql`, and `20261224000300_seed.sql` in order.
   - Create two confirmed email/password users in Auth: one test admin and one ordinary non-admin user.
   - Insert only the test admin's UID and normalized email into `catalogue_private.admin_config` (`docs/DATABASE.md`).
   - Point local `.env.local` (and `.dev.vars` for `preview:worker`) to the isolated Supabase project and `rahul-agencies-media-dev` R2 bucket.
   - Run real-session RLS checks (anon, non-admin, admin), `10 MB` PDF + `350 KB` offer poster uploads, IST schedule checks, and `preview:worker` verification, cleaning up all disposable R2 objects afterward.

# Phase 8D development status (Phase 8 complete)

## Completed & verified

- **Validity filtering & cache freshness**: Verified `(storefront)/layout.tsx` uses `export const dynamic = "force-dynamic"`, `publicClient()` uses `cache: "no-store"`, `/api/storefront` sets `Cache-Control: no-store`, and `saveOfferWithMedia` / `changeOffer` revalidate `/` and `/offers`. Scheduled and expired offers cannot remain visible due to cached storefront responses.
- **Status & RLS consistency**: Verified inclusive `starts_at <= now` and `ends_at >= now` bounds and optional null-date handling match identically across PostgreSQL `read_offers` RLS, `getOffers` / `getOfferBrands`, `getOfferStatus`, and `getAdminOffers`.
- **Complete unit test suite**: All **48** focused tests passed with `node --test tests/offer-management.test.mjs tests/offer-media.test.mjs tests/public-offers.test.mjs tests/public-catalogues.test.mjs tests/catalogue-management.test.mjs tests/product-management.test.mjs tests/product-photo.test.mjs` (Node emitted its TypeScript module-type warning).
- **Focused browser & regression verification**: Headless Chromium (`chromium-1223`) against `next start` (Webpack build) at `1280x800` and `390x844` verified:
  - Homepage banner hides when 0 eligible offers exist.
  - `/offers` search, IST date rendering, `Browse <Brand> products` (`/?brand=<uuid>`) and `Browse products` (`/`) links, and zero horizontal overflow on desktop and mobile.
  - Poster lightbox opening, `object-fit: contain` aspect ratio preservation on card and lightbox, WebP Blob download success and failure fallback, and `Escape` key dismissal.
  - No layout/overflow regressions on `/catalogues` at `390x844`.
- **Hygiene**: `git diff --check` passed; only `.env.example` is tracked among environment files; temporary browser verification scripts removed.

## Unresolved limitations & Phase 9 pre-deployment checklist

All planned MVP features (Phases 1–8) are implemented, **not yet production-ready** until the mandatory Phase 9 checks pass:

- **Real-session RLS & auth (isolated Supabase project)**: Verify anonymous, authenticated non-admin, and configured admin sessions across `products`, `company_catalogues`, `offers`, `brands`, `categories`, and `store_settings`; confirm hidden catalogues and inactive/scheduled/expired offers are excluded from public queries (`200` public vs `42501` unauthorized writes); verify `get_brand_usage()` and `reassign_brand` / `reassign_category`.
- **Worker runtime & preview (`npm run build:worker` / `preview:worker`)**: Verify authenticated admin routes, cookies, Server Actions, multipart uploads (`10 MB` PDF + cover, `350 KB` offer poster), and R2 runtime bindings/secrets without bundling secrets into client or Worker build artifacts.
- **Media, limits & production R2 CORS**: Test maximum-size (`10 MB`) PDF upload/preview, replacement, cover removal, source switching, and versioned deletion; configure production R2 bucket CORS with the exact production storefront origin (without localhost) and verify Blob downloads; verify ambiguous-save reconciliation logs.
- **Offers schedule & IST boundaries**: Test live `Asia/Kolkata` `starts_at` / `ends_at` transitions, automatic expiration without admin action, and multi-offer `OngoingOffers` banner manual scroll controls against live offers.
- **Physical mobile device & scale**: Test rear-camera product/offer capture (`capture=environment`), mobile PDF open-in-browser fallback, image lightboxes, keyboard navigation, and 1,000+ product pagination without unbounded queries.

## Next implementation step

Await approval to begin Phase 9 (integration, security, performance, and deployment readiness verification).

# Phase 8C development status

## Completed

- Updated public offers queries in [data.ts](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/lib/storefront/data.ts) (`getOffers`, `getOfferBrands`) to select `brand_id`, enforce `is_active = true` and inclusive `starts_at` / `ends_at` bounds server-side alongside RLS, support escaped title/brand search and brand filtering, limit banner offers to 6 `show_on_banner = true` items, and paginate `/offers` in 24-item batches.
- Extended [route.ts](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/app/api/storefront/route.ts), [browse.tsx](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/components/storefront/browse.tsx), and [browse-results.ts](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/components/storefront/browse-results.ts) to support `collection=offers` with live debounced search, brand dropdown/pills, `Load more` pagination, and empty/loading/error states.
- Updated [page.tsx](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/app/(storefront)/offers/page.tsx) and added [loading.tsx](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/app/(storefront)/offers/loading.tsx) with a `Back to product catalog` link and 16:10 document skeletons.
- Updated [offer-card.tsx](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/components/storefront/offer-card.tsx) with missing-image placeholder fallbacks (`Tag` / `ImageOff`), IST-labeled validity dates, `Browse <Brand> products` (`/?brand=<uuid>`) or `Browse products` (`/`) links, and a poster lightbox with `Open in browser` and WebP `Download` (with graceful CORS/fetch fallback).
- Updated [ongoing-offers.tsx](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/components/storefront/ongoing-offers.tsx) and [storefront.css](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/app/(storefront)/storefront.css) to hide completely when no eligible banner offers exist, display optional brand names and `/offers` links, and provide manual `Previous offers` / `Next offers` scroll controls without autoplay.
- Added focused unit tests in [public-offers.test.mjs](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/tests/public-offers.test.mjs).

## Changed files

- `src/lib/storefront/data.ts`
- `src/app/api/storefront/route.ts`
- `src/components/storefront/browse-results.ts`
- `src/components/storefront/browse.tsx`
- `src/components/storefront/offer-card.tsx`
- `src/components/storefront/ongoing-offers.tsx`
- `src/app/(storefront)/offers/page.tsx`
- `src/app/(storefront)/offers/loading.tsx`
- `src/app/(storefront)/storefront.css`
- `tests/public-offers.test.mjs`
- `docs/DEVELOPMENT_STATUS.md`

## Verification

- `npm run lint`, `npm run typecheck`, `npx tsc --noEmit`, and `git diff --check` passed.
- All 10 focused cases in `node --test tests/public-offers.test.mjs tests/public-catalogues.test.mjs` passed (covering `getOfferBrands`, `getOffers` date boundaries, banner eligibility, search/brand filtering, pagination, and `/api/storefront?collection=offers`).
- `npx next build --webpack` passed and compiled `/offers` and `/api/storefront` as dynamic routes.
- Headless Chromium (`chromium-1223`) verification against `next start` at `1280x800` (desktop) and `390x844` (mobile) passed: confirmed homepage banner hides when 0 eligible offers exist, zero horizontal overflow on desktop and mobile, `/offers` search, IST date rendering, missing-image placeholders, and `Browse <Brand> products` / `Browse products` links.

## Remaining limitations and Phase 9 pre-deployment checks

- Preserve all mandatory Phase 9 pre-deployment checks (real-session RLS across anon/non-admin/admin on an isolated Supabase project, authenticated Worker preview, 10 MB PDF upload/preview, IST schedule boundary transitions, production R2 CORS, and physical mobile device testing).

## Next implementation step

Stop after Phase 8C. Await approval before committing, pushing, deploying, or starting Phase 8D / Phase 9.

# Phase 8B development status

## Completed

- Added offer poster media constants ([offer-poster.ts](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/lib/media/offer-poster.ts)) targeting WebP up to `1600px` longest edge and `350 KB` while preserving original aspect ratio without cropping.
- Added server-only R2 offer poster lifecycle helpers ([offer-storage.ts](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/lib/admin/offer-storage.ts)), transactional save helper ([offer-save.ts](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/lib/admin/offer-save.ts)), and bounded multipart route ([route.ts](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/app/admin/offers/save/route.ts)) enforcing same-origin (`403`), `getAdmin()` (`401`), `Content-Length` + streaming byte cap (`413`), and still-WebP validation (`isStillWebP`).
- Updated `changeOffer` in [offers.ts](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/actions/offers.ts) to safely delete offers with attached posters by deleting the database row first and then retiring unreferenced `offers/<uuid>.webp` objects from R2 (`retireOfferPoster`).
- Preserves existing posters on metadata-only edits, cleans up newly uploaded posters on definite DB rejections, retains objects and logs reconciliation diagnostics on ambiguous DB responses, and protects shared `image_path` / `image_url` references before deletion.
- Added [offer-poster-field.tsx](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/components/admin/offer-poster-field.tsx) (gallery upload, rear-camera `capture="environment"`, `compressWebP`, preview with missing-image fallback, replace/remove/keep-current controls, compression and upload progress) and integrated it with [offer-manager.tsx](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/components/admin/offer-manager.tsx) including list thumbnails with fallback icons.
- Added focused tests in [offer-media.test.mjs](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/tests/offer-media.test.mjs) and updated [offer-management.test.mjs](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/tests/offer-management.test.mjs).

## Changed files (Phase 8A + Phase 8B uncommitted)

- `src/lib/media/offer-poster.ts`
- `src/lib/admin/offer-storage.ts`
- `src/lib/admin/offer-save.ts`
- `src/app/admin/offers/save/route.ts`
- `src/components/admin/offer-poster-field.tsx`
- `src/lib/admin/offers.ts`
- `src/lib/admin/offer-data.ts`
- `src/actions/offers.ts`
- `src/components/admin/offer-filters.tsx`
- `src/components/admin/offer-manager.tsx`
- `src/components/admin/product-combobox.tsx`
- `src/app/admin/(protected)/offers/page.tsx`
- `src/app/admin/(protected)/admin.css`
- `tests/offer-management.test.mjs`
- `tests/offer-media.test.mjs`
- `docs/DEVELOPMENT_STATUS.md`

## Verification

- `npm run lint`, `npm run typecheck`, `npx tsc --noEmit`, and `git diff --check` passed.
- All 12 cases in `node --test tests/offer-media.test.mjs tests/offer-management.test.mjs` passed (covering poster validation, 1600px / 350 KB limits, multipart route auth/origin/size caps, upload/replace/remove, shared-media protection, definite-rejection cleanup, ambiguous-save retention, and versioned deletion).
- Disposable `offers/<uuid>.webp` upload, signed GET, public HTTPS GET (`image/webp`), and DELETE (`404` verified) passed on the development R2 bucket without modifying production database records.

## Remaining limitations and Phase 8C scope

- Public `/offers` and storefront banner updates, plus authenticated browser verification of `/admin/offers` (including mobile camera capture and poster upload in Worker preview), remain pending for Phase 8C / Phase 9.

## Next implementation step

Stop after Phase 8B. Await approval before committing, pushing, deploying, or starting Phase 8C.

# Phase 8A development status

## Completed

- Replaced the deferred `/admin/offers` placeholder with the full protected offers management route ([page.tsx](file:///e:/Rahul%20Agencies/Rahul_agencies_catalogue/src/app/admin/(protected)/offers/page.tsx)), `OfferManager`, `OfferFilters`, `saveOffer` / `changeOffer` Server Actions, and Postgres-backed `getAdminOffers` queries.
- Supports creating, editing, publishing/hiding, and deleting offers with `title`, optional `subtitle` (description), optional `badge_text`, optional `brand_id` (via reusable `ProductCombobox` with inline brand creation and `allowClear`), optional `starts_at` / `ends_at` interpreted in `Asia/Kolkata` (IST) and stored in UTC, `is_active`, and `show_on_banner`.
- Derives `active`, `scheduled`, `expired`, and `hidden` statuses from `is_active`, `starts_at`, and `ends_at` without redundant database columns (`getOfferStatus`).
- Enforces server-side Zod validation, `ends_at >= starts_at` date-range checks, `requireAdmin()`, Supabase RLS, and `updated_at` optimistic concurrency checks.
- Preserves existing poster `image_url` / `image_path` references during edits and blocks deletion of offers that have attached poster media until Phase 8B media cleanup is implemented.
- Added search by offer title, status filtering (`All`, `Active`, `Scheduled`, `Expired`, `Hidden`), optional brand filtering, 24-per-page pagination with HTTP 416 count recovery, destructive delete confirmation dialog, and responsive desktop/mobile styles in `admin.css`.

## Changed files

- `src/lib/admin/offers.ts`
- `src/lib/admin/offer-data.ts`
- `src/actions/offers.ts`
- `src/components/admin/offer-filters.tsx`
- `src/components/admin/offer-manager.tsx`
- `src/components/admin/product-combobox.tsx`
- `src/app/admin/(protected)/offers/page.tsx`
- `src/app/admin/(protected)/admin.css`
- `tests/offer-management.test.mjs`
- `docs/DEVELOPMENT_STATUS.md`

## Verification

- `npm run lint`, `npm run typecheck`, `npx tsc --noEmit`, and `git diff --check` passed.
- All 7 focused cases in `node --test tests/offer-management.test.mjs` passed (covering IST datetime conversion, invalid calendar/range rejection, derived offer statuses, admin authorization, version-checked save/edit preserving media columns, visibility toggles, media-deletion guard, title/status/brand filtering, and 416 count recovery; Node emitted its TypeScript module-type warning).

## Remaining limitations and Phase 8B scope

- Poster image uploads (`offers/` R2 prefix), poster previews, and R2 media cleanup on offer replacement/deletion are deferred to Phase 8B.
- Public `/offers` and storefront banner updates, plus authenticated browser verification of `/admin/offers` against a real session, remain pending for Phase 8B / Phase 9.

## Next implementation step

Stop after Phase 8A. Await approval before committing, pushing, deploying, or starting Phase 8B.

# Phase 7D security and integration review

## Findings

- **Authorization & RLS**: `POST /admin/catalogues/save` enforces same-origin (`403`) and `getAdmin()` (`401`) before reading the request body, and `changeCatalogue` enforces `requireAdmin()` and `updated_at` row versions. Both pass the user-scoped Supabase client to PostgreSQL RLS (`admin_manage` using `catalogue_private.is_admin()`). Public `/catalogues` uses `publicClient()` with `.eq("is_active", true)` and `read_catalogues` RLS (`using (is_active)`).
- **Server-side validation & upload limits**: `route.ts` bounds multipart bodies to `catalogueBodyMaxBytes` (`10 MiB + 150 KB + 64 KB`) on both `Content-Length` and streaming `ReadableStream` reads (`413`). `prepareCatalogueUpload` validates MIME type, size, `%PDF-` / `startxref` / `%%EOF` / `xref` structure (`isCataloguePdf`), and still-WebP framing/dimensions (`isStillWebP`).
- **R2 cleanup, shared media & ambiguous saves**: Failed uploads or definite DB rejections discard newly uploaded R2 keys via `discardCatalogueObjects`. Ambiguous DB responses preserve keys and log `Catalogue save needs media reconciliation`. Updates and deletes check `company_catalogues` references across `file_path`/`cover_path`, `file_url`, and `cover_url` before deleting R2 objects (`retireCatalogueMedia`). `isManagedCatalogueUrl` blocks reattaching managed R2 URLs as external links.
- **PDF embedding & external URLs**: `safeHttps` blocks non-HTTPS, credentials, whitespace, and control characters. `isManagedPdfUrl` restricts `<iframe>` embedding (`embeddable: true`) to validated R2 PDFs matching `R2_PUBLIC_BASE_URL` and `/catalogues/<uuid>.pdf` (without query/hash). Unverified PDFs fall back to `Open in browser` + `Download`, and `file_type === "link"` entries always open in a new tab with `rel="noopener noreferrer"`.
- **R2 CORS verification**: After configuring the development R2 bucket CORS policy, disposable PDF (`catalogues/<uuid>.pdf`) and WebP (`products/<uuid>.webp`) verification passed for both `http://127.0.0.1:3000` and `http://localhost:3000`: `OPTIONS` preflight returned `204` with matching `Access-Control-Allow-Origin` and `Access-Control-Allow-Methods: GET, HEAD`; `GET` returned `200` with `application/pdf` / `image/webp`, matching `Access-Control-Allow-Origin`, and exact byte equality. Both disposable objects were deleted and verified `404` by signed `GET`. Production bucket CORS still requires the exact production storefront origin before launch; when CORS is absent, browser Blob downloads fall back cleanly to `"Download unavailable. Open the file to save it from your browser."` alongside `Open in browser`.
- **Critical bugs / blockers**: None found. Feature development (Phase 8) can safely continue after approval.

## Offline database verification

- `node supabase/build-schema.mjs --check` passed.
- `node supabase/tests/offline.mjs` (using temporary `@electric-sql/pglite@0.6.4` prefix) passed both `migrations` and `bootstrap` modes (seed replay, brief comparison, RLS/role security tests, hidden-catalogue exclusion, and rollback).

## Consolidated Phase 9 pre-deployment integration checklist

- **Real-session RLS & auth (isolated Supabase project)**:
  - Verify anonymous, authenticated non-admin, and configured admin sessions across `products`, `company_catalogues`, `offers`, `brands`, `categories`, and `store_settings`.
  - Confirm hidden catalogues and inactive/scheduled/expired offers are excluded from public queries and API routes (`200` public vs `42501` unauthorized writes).
  - Verify `get_brand_usage()` and `reassign_brand` / `reassign_category` across products, catalogues (including hidden), and offers.
- **Worker runtime & preview (`npm run build:worker` / `preview:worker`)**:
  - Verify authenticated admin routes, cookies, Server Actions, multipart uploads (`10 MB` PDF + cover), and R2 runtime bindings/secrets without bundling secrets into client or Worker build artifacts.
- **Media, limits & CORS**:
  - Test maximum-size (`10 MB`) PDF upload, preview, replacement, cover removal, source switching, and versioned deletion.
  - Test R2 CORS-enabled Blob downloads for PDF and WebP on dev and production asset domains, plus fallback behavior when blocked.
  - Verify WebP compression (`800px <= 150 KB` products/offers/covers; `1400px <= 350 KB` catalogue images) and ambiguous-save reconciliation logs.
- **Offers schedule & IST boundaries (after Phase 8)**:
  - Verify `Asia/Kolkata` inclusive `starts_at` / `ends_at` transitions, automatic expiration without admin action, and banner subset (`show_on_banner`) behavior.
- **Physical mobile device & accessibility**:
  - Test rear-camera product/offer capture (`capture=environment`), mobile PDF open-in-browser fallback, image lightbox, keyboard navigation, and responsive layouts (`390px` / `1280px`).

# Phase 7C development status

## Completed

- Completed the public `/catalogues` route using the existing cream, terracotta, and teal storefront design system and shared `Browse`, `FilterPicker`, `FilterPills`, `Modal`, and `MediaImage` components.
- Active-only Supabase queries (`getCatalogues`, `getCatalogueBrands`) filter `is_active = true`, support case-insensitive escaped search across catalogue title and brand name, list only brands with active catalogues, and paginate server-side in 24-record batches with exact counts and graceful HTTP 416 handling in `src/lib/storefront/data.ts`.
- Enforced managed R2 PDF validation (`isManagedPdfUrl` in `src/lib/storefront/data.ts`) before allowing inline `<iframe>` embedding in `CatalogueCard`. Only validated, application-managed R2 PDFs matching `R2_PUBLIC_BASE_URL` and `/catalogues/<uuid>.pdf` (without query/hash) set `embeddable: true`; unverified PDFs fall back to `Open in browser` (`target="_blank" rel="noopener noreferrer"`) + `Download` without an `<iframe>`, and external `link` catalogues always open externally.
- Updated `src/components/storefront/catalogue-card.tsx` and `src/components/storefront/media.tsx` to handle broken or missing cover and lightbox images by falling back cleanly to file-type placeholders (`FileText`, `FileImage`, `Link2`) and an accessible missing-image state inside the lightbox.
- Improved PDF viewing in `CatalogueCard` by removing the restrictive `sandbox=""` attribute that can block built-in browser PDF viewers, setting `referrerPolicy="no-referrer"`, adding a mobile-friendly open-in-browser fallback note, and promoting `Open in browser` (`target="_blank" rel="noopener noreferrer"`) alongside `Download`.
- Hardened `Download` for uploaded PDF and WebP files with normalized MIME-type matching, sanitized fallback filenames, and reliable DOM anchor attachment; external `link` catalogues open safely in a new tab without download claims, and `Browse <Brand> products` links to `/?brand=<brand_id>`.
- Added `src/app/(storefront)/catalogues/loading.tsx` and updated `src/app/(storefront)/storefront.css` for 16:10 document skeleton proportions, PDF fallback note styling, and lightbox fallback styling.
- Added focused unit tests in `tests/public-catalogues.test.mjs` covering `getCatalogueBrands`, `getCatalogues`, HTTP 416 handling, `/api/storefront?collection=catalogues`, `readFilters`, `safeHttps`, and `isManagedPdfUrl`.

## Changed files

- `src/components/storefront/catalogue-card.tsx`
- `src/components/storefront/media.tsx`
- `src/lib/storefront/data.ts`
- `src/app/(storefront)/storefront.css`
- `src/app/(storefront)/catalogues/loading.tsx`
- `tests/public-catalogues.test.mjs`
- `docs/DEVELOPMENT_STATUS.md`

## Verification

- `npm run lint`, `npm run typecheck`, `npx tsc --noEmit`, `node supabase/build-schema.mjs --check`, and `git diff --check` passed.
- All 27 focused cases passed with `node --test tests/public-catalogues.test.mjs tests/catalogue-management.test.mjs tests/product-photo.test.mjs` (using mocked Supabase REST/fetch responses for query/API tests and the existing R2/WebP fixtures; Node emitted its TypeScript module-type warning).
- `npm run build` (Turbopack) failed on this Windows machine with `connect EACCES 127.0.0.1` when `@tailwindcss/turbopack` child processes attempted loopback TCP connections to Turbopack. `next.config.ts` was left unchanged; `npx next build --webpack` passed and built `/catalogues` and `/api/storefront` as dynamic routes.
- Read-only R2 CORS preflight (`OPTIONS` to `R2_PUBLIC_BASE_URL` with `Origin: http://127.0.0.1:3000`) returned HTTP `403` with `Access-Control-Allow-Origin: null`. No remote bucket configuration was modified. Without R2 CORS headers, browser `fetch()` blob downloads fall back cleanly to `"Download unavailable. Open the file to save it from your browser."` alongside the direct `Open in browser` link.
- Headless Chromium (`chromium-1223`) verification against `next start` at `1280x800` (desktop) and `390x844` (mobile) with intercepted `/api/storefront` and `media.example.test` fixtures passed: zero horizontal overflow on desktop and mobile, search debouncing, `Load more` pagination (24 -> 26 cards), broken-cover fallback to document icon, PDF modal iframe + fallback note + close dismissal, blob download success and CORS-failure fallback message, image lightbox missing-image fallback, and `Browse <Brand> products` link (`/?brand=<uuid>`).

## Remaining limitations and Phase 7D testing requirements

- Live R2 CORS blob downloads and real-session Supabase RLS checks were not executed against remote resources (no remote bucket or production/test DB changes were made without approval).
- `supabase/tests/offline.mjs` was not run because the temporary PGlite npm prefix was not provisioned in this pass; hidden-catalogue exclusion was verified by code inspection of `read_catalogues` RLS (`using (is_active)`) and `getCatalogues` / `getCatalogueBrands` (`.eq("is_active", true)`).
- Carry forward the outstanding Phase 7B / Phase 7D verification requirements:
  - Use real admin, non-admin, and anonymous sessions against an approved isolated Supabase project to verify RLS (including hidden catalogues excluded from public queries), PDF and image uploads, cover changes, source switches, deletion, and public `/catalogues` browsing in Worker preview.
  - Configure and verify R2 CORS on the target bucket(s) if one-click browser Blob downloads are required, and test a 10 MB PDF and mobile previews on physical devices.
  - Run Ubuntu CI to verify the standard Turbopack `npm run build` and Cloudflare Workers build (`npm run build:worker`).

## Next implementation step

Stop after Phase 7C. Await approval before committing, pushing, deploying, or starting Phase 7D / Phase 8.

# Phase 7B development status

## Completed

- Admins can create catalogues from uploaded PDFs, uploaded images, or external HTTPS links. The edit form can switch among all three sources and lets admins keep, replace, or remove an optional cover. It shows file previews, image compression progress, upload status, and actionable errors.
- PDFs support up to 10 MB (10 MiB), with an external link suggested for larger documents. The browser prepares still WebP catalogue images up to 1400px and 350 KB and covers up to 800px and 150 KB. The server checks size, MIME type, and content before accepting either format.
- The same-origin multipart save route verifies the configured administrator before reading the bounded request body. The existing Supabase client and RLS handle catalogue writes. Catalogue documents and covers use the server-only R2 adapter with random keys under `catalogues/` and `covers/`.
- Confirmed deletion now supports catalogues with media. Replacement and deletion check the row version and retire old objects only after Supabase confirms the mutation. Path and URL checks preserve shared objects and leave out-of-scope media untouched. New external links use addresses outside the app’s managed media keys so those links cannot reattach files pending deletion.
- A failed upload or confirmed database rejection triggers cleanup of the new objects. If a database response is ambiguous, the server preserves the files and logs their keys for reconciliation. This phase reused the existing schema and did not write production records.

## Verification

- `npm run lint`, `npm run typecheck`, `npx tsc --noEmit`, and `npm run build` passed. The production build included the dynamic admin catalogue page and save endpoint.
- All 21 focused cases passed with `node --test tests/catalogue-management.test.mjs tests/product-photo.test.mjs`. They exercise bounded multipart uploads, file validation, source changes, cover removal, shared references, versioned deletion, failed uploads and saves, and product WebP validation. The catalogue fixtures use a mocked Supabase transport and exercise the real R2 adapter against disposable in-memory objects. Node emitted its TypeScript module-type warning.
- Local Next.js production smoke checks verified that an anonymous catalogue page request redirects to sign-in, an anonymous multipart save returns 401, and a cross-origin multipart save returns 403.
- The development R2 bucket passed signed upload and retrieval for a disposable PDF and WebP. Both reads matched the uploaded bytes and MIME type. Both random keys returned 404 before upload and after deletion. The storage smoke check did not use Supabase.

## Remaining verification and limitations

- PDF validation checks the header, end marker, and cross-reference structure. WebP validation checks framing and dimensions. These checks do not perform full document decoding or malware scanning.
- A known cleanup failure or uncertain write needs reconciliation from the server log. Check database references before deleting any logged key. Previously shared or cached public R2 URLs can remain accessible.
- Use real admin and non-admin sessions against an approved isolated Supabase project to verify PDF and image uploads, cover changes, source switches, and deletion in Worker preview. Include a 10 MB PDF and verify previews and controls on mobile.

## Next implementation step

Phase 7C is the next implementation step, after approval. Carry forward the authenticated-session, Worker preview, and mobile verification above.

# Phase 7A development status

## Completed

- The protected Company Catalogues page lists active and hidden records. Search matches catalogue titles or brand names. Brand filtering and pagination run in Supabase with an exact count, 24 records per page, and stable ordering.
- Admins can create and edit catalogues with a title, an optional description, the shared searchable brand selector with inline brand creation, and a publishing checkbox. The list also provides Publish and Hide actions.
- New catalogues use validated external HTTPS URLs. Admin links open in a new tab with `noopener noreferrer`. The server validates the URL without requesting it.
- Edits and publishing changes check the saved row version. Metadata edits preserve uploaded files and covers. Confirmed deletion is available for external-link catalogues without stored media, with the media and version checks enforced in the database request.
- The form and list use the existing admin styles and stack on smaller screens. Phase 7A uses the existing schema and RLS policies.

## Verification

- `npm run lint`, `npm run typecheck`, `npx tsc --noEmit`, and `npm run build` passed. The build listed `/admin/catalogues` as a dynamic route.
- All eight cases in `node --test tests/catalogue-management.test.mjs` passed. They exercise the action and Supabase request shapes with mocked auth and REST responses, including URL rejection, versioned edits, media preservation, deletion guards, search escaping, and pagination recovery. Node emitted a module-type warning when loading TypeScript.
- Authenticated browser flows and responsive viewport checks were not run. This phase did not run Worker build or preview, touch live data, or verify RLS with real sessions.

Phase 7B extended catalogue management to uploaded media and optional covers, as recorded above.

# Phase 6 development status

## Production verification and provisioning

- An authenticated product save reached Supabase after Auth verification, image validation and R2 upload, then returned SQLSTATE `42501`. Product actions use the verified, cookie-backed client and report safe database error codes.
- A read-only owner check confirmed the root cause on the linked production project. `catalogue_private.admin_config` has **zero rows**. The Auth UID exists, the normalized email matches `.env.local`, and the user is confirmed, undeleted, and unbanned. The installed `is_admin()` body matches the foundation migration and returns false with an empty assignment. The signed-in admin also reported an empty Brands page.
- All three migration versions are recorded remotely. Product RLS is enabled. The installed authenticated `admin_manage` policy uses `is_admin()` in both predicates and covers INSERT, UPDATE and DELETE. The `read_products` policy allows SELECT for both API roles. The authenticated role has the expected table grants and function execute permission, and neither API role can read the private admin table. The anonymous role lacks mutation grants and function execute permission.
- The [guarded missing-assignment INSERT](DATABASE.md#correction-after-approval) ran on the linked production project after explicit approval and created one row. The follow-up owner read confirmed that the assignment UID and email both match `.env.local` and the eligible Auth record. The function, policies, grants, and migration history matched the pre-change read.
- In read-only requests to the configured Supabase project, the anonymous role received HTTP 200 from product search and HTTP 401 with SQLSTATE `42501` from both admin usage queries.
- Isolated PostgreSQL reproduced the product insert denial with no admin assignment. With the matching assignment it allowed product creation with and without photo metadata, editing, and deletion. Anonymous and ordinary authenticated mutations were denied. A live R2 test with an isolated PostgreSQL `42501` rejection verified that the uploaded object was removed. The diagnostic and both correction statements were tested against the isolated schema.
- After the assignment was created, the administrator saved the intended `Colgate 100gm` product with a photo. A read of the live storefront returned exactly one match at MRP ₹92, selling price ₹90 and in stock. Its public R2 URL returned HTTP 200 and a valid 10,942-byte WebP. Chromium decoded the 400 × 400 image on the actual storefront at 390px and 1280px viewport widths.
- The create without a photo, edit, delete and ordinary authenticated non-admin mutation cases passed in isolated SQL tests with simulated request claims. They still need a separate end-to-end pass with real sessions against an approved test project. No disposable products were written to production.

## Interrupted work reviewed

The working tree already had a product creation action, a paginated search by product or brand name, searchable taxonomy comboboxes, inline creation that returned the saved row, recent choices derived from existing products, Save & Add Another, and duplicate drafts. The list and form had initial responsive styling. Edit, confirmed delete, quick stock changes, brand/category/stock filters, and live discount feedback were missing. The existing Supabase search function already supported the requested filters.

## Completed functionality

- Add and edit products with validated INR prices, automatic discount feedback, and stock status. The server rejects selling prices above MRP. Edit and stock actions check the row version so stale submissions cannot overwrite a newer change.
- Confirm deletion for products with or without photos. A product change commits in Supabase before the server retires its previous stored photo.
- Search by product or brand name and combine brand, category, and stock filters. Supabase returns 24 products per page with an exact count. Pagination keeps the active filters.
- Type to search for brands and categories and select with the keyboard or pointer. Inline creation saves the new taxonomy row to Supabase and selects the returned row. Recent options come from recent product creation and successful saves during the open product management session.
- Save & Add Another clears the product fields, keeps the selected brand and category, and returns focus to the product name. Duplicate Product prefills an unsaved draft with the original product details and stock status. The draft creates a separate product on save, with its own ID.
- Use a stacked mobile form and list and a two-column form and compact list on wider screens. Existing safe HTTPS image URLs are used for list thumbnails.
- Choose a gallery photo or request rear-camera capture. Preview, replace, or remove the photo before saving. Browser canvas encoding preserves the decoded orientation and aspect ratio, and emits still WebP with a maximum 800px edge and 150,000 bytes. The form shows compression progress, an upload/save indicator, and actionable errors.
- Use a server-only S3-compatible R2 adapter with immutable, randomly generated object keys. Product actions verify the administrator, validate WebP signatures, chunk framing and dimensions, and write the URL and key together. The server checks for remaining product references before retiring an old object. Duplicate drafts start without a copied object reference.
- Clean up newly uploaded objects after a confirmed database rejection. An unconfirmed write preserves the object and logs its key and product ID for reconciliation. Storage failures are reported to the admin after bounded request retries. Existing objects outside the configured media location are left in storage.

## Pending functionality

Store logo upload remains pending. Product cleanup has bounded retries and server diagnostics. A durable reconciliation job is still pending. Before manually deleting a logged object, check whether its exact key is linked to a product. A previously cached public image can remain visible until its cache expires. Validation on the server checks the WebP container and frame headers. The browser performs image decoding. Camera behavior still needs a physical phone test.

## Verification

- `npm run lint`, `npm run typecheck`, `npx tsc --noEmit`, and `npm run build` passed. The production build compiled the dynamic `/admin/products` route.
- `npm run build:worker` and local Worker preview passed. The protected routes remained dynamic in the clean Worker build. A scan verified that neither R2 credential appeared in generated client assets or the Worker environment bundle. OpenNext emitted Windows, compatibility date, and experimental Node middleware warnings. Wrangler's preview log and registry were redirected to ignored workspace paths.
- Nine focused Node tests passed. They cover price and URL state, Supabase row versions, safe database error responses, accepted still WebPs and color profiles, and rejection of malformed, animated, oversized or out-of-bounds images. Run `node --test tests/product-management.test.mjs tests/product-photo.test.mjs`.
- `node supabase/build-schema.mjs --check` and the offline PostgreSQL suites passed for both migrations and the bootstrap schema. The SQL fixtures exercise rejected photo replacement, preservation of the original photo after rejection, storefront search returning the new image metadata, and version-checked deletion.
- A live R2 test in `rahul-agencies-media-dev` passed signed upload, signed retrieval, public HTTPS retrieval, byte equality, and deletion verified by signed HTTP 404. Re-run with `node --env-file=.env.local tests/r2-smoke.mjs rahul-agencies-media-dev`.
- The storage adapter also passed a real upload, signed read, and delete in a local Workerd fixture using the project's compatibility date and flags. The fixture supplied credentials as runtime bindings and verified signed HTTP 404 after deletion.
- A separate test using disposable R2 objects and isolated PostgreSQL passed failed-save cleanup, replacement, preservation of shared objects until the last SQL reference was gone, and storage cleanup after deleting the replacement's product. Its SQL fixture tests the production lifecycle helpers. It does not exercise Supabase Auth. Re-run `node --env-file=.env.local tests/r2-lifecycle.mjs rahul-agencies-media-dev <PGlite-prefix>`.
- An isolated Chromium fixture rendered the product form at 390px and 1280px, checked the rear-camera input attribute, and converted a 1200 × 600 JPEG with EXIF rotation to a correctly oriented 400 × 800 WebP within 150 KB. The browser output passed the server validator, and preview removal passed. The actual storefront image component loaded and decoded a disposable R2 object in the same fixture. No product was inserted into the live storefront for this check.
- Local Next.js and the full Worker preview rejected anonymous multipart photo saves and product deletion actions with a sign-in redirect. Run `node tests/media-auth-smoke.mjs http://127.0.0.1:3176` against a local production build or pass the local Worker preview URL.
- The production admin save with a photo was verified above. The remaining real-session security checks belong on an isolated Supabase project. Physical-device rear camera capture still needs a phone test.

## External configuration

1. Local Next.js uses the four existing R2 settings and `R2_PUBLIC_BASE_URL` in ignored `.env.local`. The adapter derives the standard S3 endpoint from `R2_ACCOUNT_ID`. Set `R2_S3_ENDPOINT` only when an account-specific jurisdiction override is needed. Use **Object Read & Write** credentials scoped to the bucket. [Cloudflare R2 authentication](https://developers.cloudflare.com/r2/api/tokens/)
2. The browser uses the configured asset URL. The development bucket uses its `r2.dev` URL. Production requires an approved custom asset domain or a controlled Worker read endpoint. [Cloudflare R2 public buckets and custom domains](https://developers.cloudflare.com/r2/buckets/public-buckets/)
3. Build Worker artifacts from a clean environment without credential-bearing Next.js dotenv files. OpenNext 1.21.2 copies these files' variables into the Worker server bundle. Provide public Supabase build settings through the build environment, and provide R2 settings to the Worker at runtime through ignored `.dev.vars` for local preview or server-side Worker secrets for an approved deployment.
4. For every new environment, provision the confirmed Auth user and insert its matching UUID and normalized email into `catalogue_private.admin_config`. The migrations leave the singleton empty. Set the same values in `ADMIN_USER_ID` and `ADMIN_EMAIL` and verify the match before using admin writes. [Authentication](AUTHENTICATION.md) · [Database provisioning](DATABASE.md#connecting-a-real-project-after-approval)

## Remaining verification

On an isolated Supabase project, verify a real admin session can create without a photo, edit, replace or remove a photo, and delete a product. Verify that a real non-admin session cannot mutate products and that auth and uploads work in Worker preview with runtime secrets. On a physical phone, verify rear camera capture and save. The viewport checks used Chromium emulation.
