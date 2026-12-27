# Production Deployment Checklist

## 1. Supabase Production Setup
- Confirm target production project (e.g. `rahul-agencies-catalogue`, `ap-south-1`).
- Verify migrations `20261224000100_foundation.sql`, `20261224000200_queries.sql`, and `20261224000300_seed.sql` are applied (`supabase migration list`).
- Verify seed counts: `36` categories, `42` brands, `1` `store_settings` row.
- Disable public Auth signup in **Authentication → Sign In / Providers** (`enable_signup = false`).
- Create the single confirmed administrator email/password user in **Authentication → Users**.
- Insert that administrator's UID and normalized email into `catalogue_private.admin_config` (`docs/DATABASE.md`).
- Confirm `rls_enabled = true` on all 7 tables and zero public access to `catalogue_private`.

## 2. Cloudflare R2 Production Setup
- Provision production R2 bucket (e.g. `rahul-agencies-media`) in `APAC` (`Standard` storage class).
- Attach a production custom asset domain (do not use the `r2.dev` development URL in production).
- Configure production CORS on the bucket allowing `GET` and `HEAD` from `https://<your-storefront-domain>` (`AllowedHeaders: ["Range"]`, `ExposeHeaders: ["Content-Type", "Content-Length", "ETag"]`, `MaxAgeSeconds: 3600`).
- Create a bucket-scoped R2 API Token (**Object Read & Write**, scoped strictly to the production bucket).

## 3. Cloudflare Worker Environment & Secrets
- Public build/runtime variables:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- Server-only Worker secrets (`wrangler secret put` or Cloudflare Dashboard → Workers → Settings → Variables and Secrets):
  - `ADMIN_EMAIL` (normalized lowercase, matching `catalogue_private.admin_config`)
  - `ADMIN_USER_ID` (UUID, matching `catalogue_private.admin_config`)
  - `R2_ACCOUNT_ID`
  - `R2_BUCKET_NAME`
  - `R2_ACCESS_KEY_ID`
  - `R2_SECRET_ACCESS_KEY`
  - `R2_PUBLIC_BASE_URL` (`https://<your-custom-asset-domain>`)
- Build and deploy from a clean Linux/CI environment (`npm run build:worker` + `npx wrangler deploy`, only after user approval).
- Attach custom domain route in Cloudflare Workers.

## 4. Cloudflare Cache Rules
- Ensure Cloudflare CDN **does not** cache HTML/RSC/API responses for `/`, `/offers`, `/catalogues`, `/about`, `/api/storefront`, or `/admin/*` (respect origin `Cache-Control: no-store` and `private, no-store`).
- Allow immutable caching (`max-age=31536000, immutable`) for `/_next/static/*` and UUID-versioned R2 media assets.

## 5. Backup & Rollback Procedures
- **Database**: Capture a recoverable snapshot/backup before schema changes or production launch; verify retention policy for your Supabase plan.
- **Media**: Back up R2 objects independently before bulk operations; keep `store_settings` and `admin_config` recovery steps documented (`docs/DATABASE.md`).
- **Worker Rollback**: Use `npx wrangler rollback` (or redeploy the prior verified Git commit) if a production Worker regression occurs. If a schema change caused the issue, disable admin access first and restore from the pre-change database snapshot.
