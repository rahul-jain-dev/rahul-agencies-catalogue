# Rahul Agencies — authoritative MVP requirements

Revision: 2026-12-24. This consolidated brief supersedes earlier drafts where they conflict. Rahul Agencies is the default identity, not a permanently hardcoded name. Build a single-store full-stack catalog/CMS, initially 20–50 products, scalable to 1,000+; expected 500–800 daily visitors. Prioritize mobile admin entry and low running costs. Future multi-store SaaS, ordering, payments, customer accounts, analytics, barcode/AI/import are out of scope.

## Product boundaries
- Public visitors need no login. They may browse, search, filter, inspect products, view/download available company catalogues, see active offers, and read About Us. No cart, checkout, order forms, accounts, or public admin/login links.
- Protected `/admin` direct access only; one configured authorized admin, email/password, no public signup. Admin can see all content and control products, categories, brands, catalogues, offers and store identity. Sign out and View Storefront available. Admin overview displays real database counts, not mock statistics.
- Public routes: `/` (Catalog), `/catalogues`, `/offers`, `/about` with cohesive navigation; URL query state for catalog search/filters; BrandMark returns to catalog/reset. Admin routes `/admin`, `/admin/login`, `/admin/products`, `/admin/categories`, `/admin/brands`, `/admin/catalogues`, `/admin/offers`, `/admin/settings`. Use shared layouts. Preserve filter intent when navigating from company catalogue to brand products.

## Customer experience
- Catalog: header dynamic store name/logo, four tabs, search CTA; compact heading and accurate counts. Ongoing offer banner includes currently active offers with show_on_banner enabled, auto-hides if empty, links to all offers. Search debounced 300ms, product name + brand; searchable brand and category dropdowns and horizontal category pills, clear/reset. Show only categories/brands having products (including out-of-stock products); not unused seeds. Server/database pagination 24 products per request, deterministic ordering and accurate filtered count; Load More, reset on filter changes, discard stale requests. Responsive 4/3/2 columns, image 4:3, brand/category, title, selling price in INR, MRP strikethrough only if discounted, savings and percent calculated from prices. Never show discount when MRP=0 or selling price equals MRP. Show out-of-stock label clearly; product detail dialog read-only with photo and prices, stock, close/escape/backdrop. No purchases.
- Company catalogues: active only, searchable title/brand and brand filter with catalogues; title, description, brand, date, type badge, cover or document tile. View PDF/image/link, download uploaded files where supported, Browse [Brand] Products. Large PDFs can be linked externally. External URL must be safe HTTPS; open with noopener/noreferrer. Do not fetch arbitrary external URLs server-side. No claim that external links are downloadable.
- Offers: all currently active (is_active, optional start/end inclusive), poster optional, zoom lightbox, badge, title, subtitle/details, optional brand, dates, empty state. Banner subset only. Interpret admin date/time in Asia/Kolkata; store timestamps UTC and render in IST. Scheduled expiration must work without an admin action; use bounded cache TTL or dynamic time-aware read.
- About: dynamic store name, logo, description, optional address, Google Maps HTTPS link, Get Directions, phone, opening hours. No invented address or location, hide absent fields and avoid embedding a map unless configured. Keep name/title/metadata consistent across website/admin.

## Admin experience
- Overview actual totals, in/out of stock, active offers, brands/categories, catalogue counts; no sales metrics or fake stats.
- Products: mobile-first fast entry; separate gallery upload (`accept=image/*`) and camera input (`capture=environment`), device fallback; compression preview, original/compressed KB. Name incl pack size, searchable expandable brand/category, MRP and selling price with live discount, stock toggle. Price finite nonnegative fixed decimal INR; selling_price <= mrp. Edit/delete confirmation, quick stock toggle; database-backed search and 24-per-page management. No product fake seed.
- Categories/brands: searchable, create inline from form, create/rename/delete on management page, case-insensitive trim uniqueness, usage counts; reject deletion while referenced, allow explicit reassignment to another entry first (transactional). Brand usage includes products, catalogues, offers. Name changes propagate via FK relations. Do not delete products as a side effect.
- Catalogues: admin sees active/hidden, create/edit/delete, status toggle, brand, title, description, select upload PDF (10 MB max) or compressed image OR external HTTPS link. Optional compressed cover. Preview media, replace/remove safely. Same search/list hierarchy; paginate large lists.
- Offers: see active, scheduled, expired, inactive; create/edit/delete; title, subtitle, badge, optional brand, optional poster (camera or gallery), scheduled dates, active toggle and show_on_banner default true, preview poster. Validate end >= start. Offer doesn't change product prices by itself.
- Store settings: edit name, logo, description, phone, address, maps URL, business hours and website title/description; defaults name Rahul Agencies, neutral logo placeholder; no placeholder facts. Optional values hidden publicly. Central `store_settings` singleton, editable by admin only.

## Stack and deployment
Next.js 16 App Router + src/, TypeScript, Tailwind CSS, lucide-react, zod, browser-image-compression, Supabase PostgreSQL + Auth using @supabase/ssr, Cloudflare R2 for media; Cloudflare Workers via OpenNext is first deployment candidate, AWS Lightsail is fallback. Maintain ordinary Node.js build/start. Use GitHub private repository and CI. Do not assume Workers-only binding is always available; isolate storage adapter. Free-first; no live services or paid deployment without user approval. Vercel Hobby is not suitable for a real commercial store. AWS credits must be verified before use. Keep compatibility date and dependency override under review; test authenticated routes, cookies, actions, uploads and caching in Workers runtime, not merely starter page.

## Data architecture (proposed normalized six-table schema)
- `categories`: UUID id, name, created_at, updated_at; trim, nonempty, unique lower(trim(name)).
- `brands`: same as categories.
- `products`: UUID id, name, brand_id FK brands, category_id FK categories (NOT NULL, ON DELETE RESTRICT), mrp, selling_price numeric(12,2), image_url/path nullable paired, in_stock default true, created_at, updated_at; CHECK finite nonnegative prices and selling <= mrp; indexes on FK filters, stock, deterministic created_at/id ordering.
- `company_catalogues`: UUID id, brand_id FK (required), title, description optional, file_type pdf/image/link, file_url, file_path (null only for external link), cover_url/path pair optional, is_active default true, timestamps; indexes brand/active/order. Uploaded files require path; external link retains no storage path.
- `offers`: UUID id, brand_id nullable FK, title, subtitle, badge_text, image_url/path optional pair, starts_at/ends_at timestamptz nullable, is_active and show_on_banner, timestamps; CHECK dates; index visibility/order. FK deletion restrict until reassigned/unlinked.
- `store_settings`: fixed singleton id, store_name required, logo_url/path pair, about_description, phone, address, maps_url, opening_hours, website_title, website_description, timestamps. Seed exactly one row with default name Rahul Agencies; other fields null. No secrets or admin identity in public settings.
- Prefer foreign keys over earlier text brand/category fields so renames reflect everywhere. Explicitly document this revised architecture. UUID keys, updated_at triggers, deterministic order. Use versioned SQL migrations as canonical and generate/maintain `supabase/schema.sql` for clean bootstraps (avoid drift or double application). Seed idempotently and non-destructively; never truncate live data. Define `get_distinct_categories()` and `get_distinct_brands()` security-invoker RPCs returning IDs/names sorted, from categories/brands referenced by products; grant SELECT/RPC only to relevant roles. For search use security-invoker joined catalog view or parameterized RPC to query brand and product name in Postgres; never fetch all client-side. Keep exact counts and avoid unsafe string interpolation; sanitize PostgREST grammar metacharacters and wildcard handling if using `.or()`.

## Authorization and security
- Supabase email/password; signup disabled in Auth dashboard; provision one admin manually. Require a verified Supabase user whose user ID and normalized email both match the configured admin. Verify both on the server using auth.getUser or verified claims. Use protected database authorization configuration for RLS and align both values with server environment variables. Never use editable user_metadata or public store_settings for privilege. Explicit documented provisioning step, fail closed until configured. No secrets in source, env template contains placeholders only. Public anon and authenticated non-admin: SELECT on products/categories/brands/public store fields, only active catalogues and currently active offers. Admin SELECT all, insert/update/delete scoped to required tables; store settings update singleton only. RLS enabled on all six tables; explicit policies/grants, no broad writable security-definer helper, security invoker RPCs/views; validate access via real anon/non-admin/admin tests. Server actions and routes independently authorize, proxy refresh cookies not sole protection. Use src/proxy.ts on Next 16 if supported; if Workers compatibility blocks it, report and test safe alternative without weakening auth. Never expose service-role/secret/R2 credentials client-side. Rate-limit sensitive endpoints, sanitize input and safe URL schemes; no public uploads. Validate all forms on server, DB constraints authoritative. Revalidate storefront and admin after successful mutation; don't leak admin responses through public caching.

## Media and cost strategy
- Media in Cloudflare R2 (supersedes Supabase storage in early draft). A server-only portable object-store interface, R2 S3-compatible credentials or isolated adapter; UUID keys `products/`, `offers/`, `catalogues/`, `covers/`, `logos/`; DB retains both URL and path for owned objects. Admin-authorized upload/delete endpoints, validate MIME/signature and actual bytes, size, allowed prefixes and ownership; never accept arbitrary user-provided paths for deletion. Validate external links only, don't proxy them. Avoid sending 10MB PDF via a default-size-limited Server Action; use separately validated upload route or securely authorized direct-upload/finalize flow. Never expose secret keys in browser. Set immutable cache headers for UUID versions, lazy-load native images (avoid transformation fees), configure `images.unoptimized` if Next Image used; accessible alt and responsive sizing. Client compression target 800px WebP <=150KB for products/offers/covers; catalogue image <=1400px, <=350KB; logo optimized <=100KB; PDF <=10MB. Server rejects oversized files rather than assuming compression succeeds. Remove uploaded orphan if record insert fails; replace DB record first, then remove prior file; handle cleanup failure explicitly and retry safely; never delete an external URL. Hidden catalogues and inactive or expired offers must disappear from public queries. Previously shared public R2 media URLs may remain accessible. Use production custom asset domain or controlled Worker endpoint, not r2.dev development endpoint. Track storage/request/egress usage and backups; no actual cloud account setup now.

## Initial exact seed list

### Categories (36; no Atta/Staples or Stationery)

1. Bath Soaps
2. Detergents (Bars, Powders & Liquids)
3. Liquid Handwash
4. Dishwash (Bars & Liquids)
5. Bathroom & Toilet Cleaners
6. Home Cleaning Tools
7. Cooking Oils
8. Ghee
9. Dry Fruits
10. Spices & Masalas
11. Biscuits
12. Namkeen
13. Chocolates & Toffees
14. Hair Oils
15. Hair Colour & Dye
16. Mehndi
17. Perfumes & Deodorants
18. Body Lotions
19. Face Creams
20. Shaving Essentials
21. Agarbatti & Dhoop
22. Pooja Essentials
23. Shampoos & Conditioners
24. Oral Care (Toothpaste & Brushes)
25. Floor & Surface Cleaners
26. Mosquito & Pest Control
27. Air Fresheners
28. Tea, Coffee & Beverages
29. Chips, Noodles & Instant Foods
30. Sanitary Pads & Feminine Hygiene
31. Baby Care & Diapers
32. Face Wash & Talcum Powder
33. Antiseptics, Balms & Wellness
34. Sauces, Jams & Pickles
35. Mouth Fresheners & Digestives
36. Everyday Utilities

### Brands (42; exact spelling and order)

1. Anchor
2. Anjani Namkeen
3. Bajaj Consumer Care
4. Bellar
5. Bharti Mahila (Loose Agarbatti)
6. Bhor Detergent
7. Bikaji
8. Cadbury (Mondelēz)
9. Candy
10. CavinKare (Chik)
11. Ciba
12. Colgate-Palmolive
13. Cycle Pure Agarbatti
14. Dabur
15. Divine Agarbatti
16. DS Group
17. Elois
18. Emami
19. Garnier
20. Gillette (P&G)
21. Godrej (GCPL)
22. Himalaya
23. Hindustan Unilever (HUL)
24. ITC
25. Kaveri Mehndi
26. Maheshwari Tea
27. Marico
28. Neha Mehndi
29. Paras
30. Patanjali
31. Perfetti Van Melle
32. Perfume
33. Pooja Items
34. Priyagold
35. Raj (Detergent & Soap)
36. Reckitt (Dettol)
37. RSPL (Ghadi)
38. Shagun Dry Fruits
39. Spiritual Solutions
40. Ujala
41. Wagh Bakri Tea
42. Zed Black (MDPH)

Never seed Dyna, Kissan, or Lacy (Chacha Chaudhary). Do not auto-delete existing production entries when running updated seeds. Both lists are expandable in admin; public counts come from actual products.
