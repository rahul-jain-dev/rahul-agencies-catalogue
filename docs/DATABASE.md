# Database and access control

## Installation and migration history

Use a fresh Supabase PostgreSQL database with Auth, the standard API roles and an owner that can read Auth users. Keep only the application’s public schema exposed for these tables and RPCs. Exclude `catalogue_private` from exposed schemas. Review existing objects, grants, backups and migration history before any approved application to an existing database.

The canonical files live in `supabase/migrations/`. Apply each version once, in order, as an atomic migration.

| Version | Contents |
| --- | --- |
| `20261224000100_foundation.sql` | Protected admin configuration, checks, triggers, keys, indexes, RLS and grants |
| `20261224000200_queries.sql` | Search, filters, usage counts and transactional reassignment |
| `20261224000300_seed.sql` | Initial names and singleton store settings |

Run `node supabase/build-schema.mjs` after adding a migration and `node supabase/build-schema.mjs --check` to detect drift. The generated `supabase/schema.sql` wraps the same SQL in one transaction for a clean, standalone bootstrap. Choose one path per database. The standalone file creates no Supabase CLI migration history. Running the migration files over that database would repeat DDL. Use the migration path for a managed project, and reconcile any existing manual bootstrap with the migration history before adopting the CLI. Add forward migrations for subsequent changes.

The seed matches the ordered lists in [the brief](PROJECT_BRIEF.md). It creates 36 categories, 42 brands and one settings row named Rahul Agencies with empty optional fields. Products, offers, catalogues and admin configuration start empty. Stable initial UUIDs and conflict handling preserve edits, including renames, when replayed. A replay can restore a deleted seed, so keep the seed as a one-time migration. Display order comes from the query.

## Relationships and validation

All six tables have UUID keys, immutable identities, a creation timestamp and a database-maintained update timestamp.

- `categories` and `brands` trim names and enforce case-insensitive uniqueness. `products` requires one of each. Names are resolved through foreign keys so renames immediately appear in joined results.
- `products` retains out-of-stock items. INR prices are finite nonnegative `numeric(12,2)` with selling price at most MRP. Reject excess decimal places in server validation before PostgreSQL rounds them.
- `company_catalogues` requires a brand. A PDF or image has both a media URL and a path. An external HTTPS link has a null path. Covers are optional.
- `offers` has an optional brand, independent active and banner flags, and inclusive optional `timestamptz` endpoints. End must be at or after start. Convert Asia/Kolkata input to UTC instants and display in IST. Read dynamically or expire cache at schedule boundaries. Apply `show_on_banner` only to the banner subset.
- `store_settings` has one fixed UUID and public fields only. The admin can edit the seeded row. Keep all authorization data in the private schema.
- Referenced brands and categories use `ON DELETE RESTRICT`. Brand references include hidden catalogues and all offer statuses. Resolve references before direct deletion or explicitly confirm an atomic transfer.

Owned R2 media uses paired HTTPS URL and relative key, with the key at the end of the URL. Use lowercase UUID filenames, WebP for images and PDF for documents. Prefixes are `products/`, `offers/`, `catalogues/`, `covers/` and `logos/`. Public URLs may outlive visibility changes. The database checks format and pairing. The server must parse URLs, restrict Maps links and asset hosts, validate actual bytes, file size, MIME type and object ownership, and control cleanup. Never fetch arbitrary links or accept client-selected deletion paths. Keep R2 behind a server adapter. These migrations create no buckets.

## RLS and privileges

| Resource | Anonymous and authenticated non-admin | Authorized admin |
| --- | --- | --- |
| Products, brands, categories | Read all | Read, create, edit and delete within constraints |
| Company catalogues | Read active only | Manage all |
| Offers | Read active within both time bounds | Manage all |
| Store settings | Read the singleton | Read and update only |
| Private admin configuration | No table access | No table access |

The two signed-in user types share the `authenticated` database role. RLS checks the identity for every protected operation. An unauthorized update or delete may affect zero rows. Check the affected row count before announcing success. All public functions use invoker privileges and a fixed empty search path. Only `catalogue_private.is_admin()` uses definer privileges. Its only result is a boolean. The owner must be trusted. API users cannot edit its code or read the configuration. Only authenticated callers receive execute permission for this helper.

The helper compares the trusted Auth UID and top-level JWT email to the configured pair and checks the current confirmed, undeleted, unbanned Auth user. Email comparison uses lowercase and trimmed spaces. Missing configuration or mismatched identity denies admin access. User-editable metadata has no authority. Supabase verifies the JWT before setting claims. Keep arbitrary SQL and direct database access away from API users.

Use a separate anonymous client for public pages, including when the viewer has an admin session. Admin RLS intentionally includes hidden rows. Keep private responses out of public caches. Phase 3 must verify the user independently on every protected route and server action using Supabase Auth, compare both values with server configuration, deny missing values, and pass the user session through to RLS. Cookie refresh alone grants no access. Use the publishable key for user-scoped calls. Never send a service key or admin configuration to a browser.

## RPC contracts

| Function | Result and access |
| --- | --- |
| `get_distinct_categories()`, `get_distinct_brands()` | Public IDs and names sorted by name and ID, limited to entries referenced by products regardless of stock |
| `search_products(p_search, p_brand_id, p_category_id, p_in_stock, p_page)` | One row with exact `total_count` and JSONB `items` including joined names. Optional filters default to null, page defaults to 1. |
| `get_category_usage()`, `get_brand_usage()` | Admin counts including zero-use entries. Brands have separate product, catalogue and offer counts. Non-admin authenticated callers receive no rows. |
| `reassign_category(source_id, target_id)`, `reassign_brand(source_id, target_id)` | Admin only. Locks both parents in UUID order, transfers every reference and deletes the old parent in one call. Any failure rolls back the operation. |

Pass typed RPC arguments. Search matches literal case-insensitive substrings in product and brand names. Punctuation and SQL wildcards are literal. The page size is 24, sorted by newest creation time then descending UUID. Empty pages retain the filtered count. Reset pagination when filters or data change. On serialization or deadlock errors recheck the selection and retry the entire transaction. After a lost response check whether the source still exists before retrying.

## Connecting a real project after approval

1. Confirm the intended project reference and recovery point. Use the [Supabase migration workflow](https://supabase.com/docs/guides/deployment/database-migrations) with a trusted operator account. Initialize local CLI configuration if needed. Link the approved project, compare local and remote migration history, inspect the pending versions in a dry run and apply only approved versions in timestamp order. Verify all three versions and initial counts. Keep the CLI's local state and credentials out of Git.
2. Disable public signup in Auth. Provision and confirm the single email/password administrator manually. Record the Auth user UUID and normalized email in the server secret store. Use the project URL and publishable key for `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. For local development copy the placeholder names to ignored `.env.local`. Supply `ADMIN_USER_ID` and `ADMIN_EMAIL` only to the server. Keep real values out of migrations, logs and source control.
3. Provision `catalogue_private.admin_config` in every environment before enabling admin use. The migrations intentionally leave it empty. As database owner, bind the same UID and normalized email to the following parameterized statement using a trusted SQL client. The parameters are the UID and email in that order. Require exactly one row inserted. A conflict indicates an existing assignment and requires review.

```sql
insert into catalogue_private.admin_config (user_id, email)
select id, lower(btrim(email))
from auth.users
where id = $1::uuid
  and lower(btrim(email)) = lower(btrim($2::text))
  and email_confirmed_at is not null
  and deleted_at is null
  and (banned_until is null or banned_until <= now());
```

4. Verify authorization with a fresh session. To revoke access remove the private assignment as owner, invalidate sessions and clear the server values. Deleting the Auth user also removes the assignment. For a replacement, verify the new identity before provisioning again. Coordinate both configurations while admin access is disabled.

## Diagnose a product save rejected with SQLSTATE 42501

Open the SQL Editor in the same project as `NEXT_PUBLIC_SUPABASE_URL` using an owner account. Replace the placeholders privately with the matching values from `.env.local`. These queries return identity match flags, policy definitions and grants. Keep the actual UUID and email out of shared output.

```sql
with expected as (
  select '<ADMIN_USER_ID>'::uuid as user_id, lower(btrim('<ADMIN_EMAIL>')) as email
)
select
  exists (select 1 from auth.users u where u.id = e.user_id) as auth_uid_exists,
  exists (select 1 from auth.users u where u.id = e.user_id
    and lower(btrim(u.email)) = e.email) as auth_email_matches,
  exists (select 1 from auth.users u where u.id = e.user_id
    and lower(btrim(u.email)) = e.email and u.email_confirmed_at is not null
    and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())) as auth_user_eligible,
  exists (select 1 from catalogue_private.admin_config) as admin_config_exists,
  exists (select 1 from catalogue_private.admin_config c where c.singleton
    and c.user_id = e.user_id and c.email = e.email) as admin_config_matches
from expected e;

select pg_get_functiondef(to_regprocedure('catalogue_private.is_admin()')) as admin_function;

select relrowsecurity as rls_enabled, relforcerowsecurity as rls_forced
from pg_class where oid = to_regclass('public.products');

select policyname, permissive, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public' and tablename = 'products'
order by policyname;

select r as role, has_table_privilege(r, 'public.products', 'SELECT') as can_select,
  has_table_privilege(r, 'public.products', 'INSERT') as can_insert,
  has_table_privilege(r, 'public.products', 'UPDATE') as can_update,
  has_table_privilege(r, 'public.products', 'DELETE') as can_delete,
  has_schema_privilege(r, 'catalogue_private', 'USAGE') as private_schema_usage,
  has_function_privilege(r, to_regprocedure('catalogue_private.is_admin()'), 'EXECUTE') as can_call_admin_function
from unnest(array['anon', 'authenticated']) as roles(r);

select to_regclass('supabase_migrations.schema_migrations') is not null as has_cli_history;
```

If `has_cli_history` is true, check the recorded versions. A manually bootstrapped database can have matching schema objects with no CLI entries, so compare the installed objects before considering any changes to migration history.

```sql
select version from supabase_migrations.schema_migrations
where version in ('20261224000100', '20261224000200', '20261224000300')
order by version;
```

The expected product policies are `admin_manage` for ALL operations by the authenticated role using `catalogue_private.is_admin()`, and `read_products` for SELECT by both API roles. The authenticated role has table write grants subject to RLS. To check the actual signed-in session without performing a write, open the first page of Admin → Brands with search cleared. When the installed `get_brand_usage()` definition matches the migration, a zero-row result without an error and with existing public brands means the helper rejected that session. The same check is available under Admin → Categories.

### Correction after approval

Run the applicable statement only after confirming that the intended Auth user is eligible and you have approval for the remote change. Each statement changes at most the singleton admin assignment. An empty result means no change was made.

For a missing assignment, insert the verified Auth identity with a conflict guard.

```sql
insert into catalogue_private.admin_config (singleton, user_id, email)
select true, u.id, lower(btrim(u.email))
from auth.users u
where u.id = '<ADMIN_USER_ID>'::uuid
  and lower(btrim(u.email)) = lower(btrim('<ADMIN_EMAIL>'))
  and u.email_confirmed_at is not null and u.deleted_at is null
  and (u.banned_until is null or u.banned_until <= now())
on conflict (singleton) do nothing
returning singleton as assignment_created;
```

For an incorrect existing assignment, confirm the current pair privately as owner and get approval for the reassignment. The update matches both reviewed values so a concurrent change leaves the newer assignment intact.

```sql
update catalogue_private.admin_config c
set user_id = u.id, email = lower(btrim(u.email))
from auth.users u
where c.singleton
  and c.user_id = '<REVIEWED_CURRENT_ADMIN_UUID>'::uuid
  and c.email = lower(btrim('<REVIEWED_CURRENT_ADMIN_EMAIL>'))
  and u.id = '<ADMIN_USER_ID>'::uuid
  and lower(btrim(u.email)) = lower(btrim('<ADMIN_EMAIL>'))
  and u.email_confirmed_at is not null and u.deleted_at is null
  and (u.banned_until is null or u.banned_until <= now())
  and (c.user_id, c.email) is distinct from (u.id, lower(btrim(u.email)))
returning singleton as assignment_updated;
```

After the correction, use a fresh sign-in and confirm Admin → Brands lists the existing brands. Run disposable product creation with and without a photo, editing, deletion, and non-admin mutation checks on the isolated test project.

## Validation

Run these checks from the repository root. `supabase/tests/security.sql` requires a fresh disposable local database. It creates transactional test identities and content, assumes API roles, sets local claims and rolls back. Use a dedicated connection with stop-on-error. Closing a failed session rolls back any open transaction. Keep this script off live databases.

For local Supabase, start an isolated CLI project with Docker and apply the three migration files to its fresh database. Verify the local host and port and run as the database owner, for example with the default local port.

```sh
psql -X -h 127.0.0.1 -p 54322 -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/security.sql
```

For offline SQL verification without a Supabase stack, the following PowerShell commands use a temporary npm prefix. The runner starts two in-memory PostgreSQL instances. It supplies test-only Auth tables and claim readers, applies each installation path, replays the seed, checks every name against the brief, runs the role tests and checks rollback.

```powershell
$catalogueLab = Join-Path ([IO.Path]::GetTempPath()) ('rahul-pg-' + [guid]::NewGuid())
npm install --prefix $catalogueLab --ignore-scripts --no-save --package-lock=false @electric-sql/pglite@0.6.4
node supabase/build-schema.mjs --check
node supabase/tests/offline.mjs $catalogueLab
```

The tests cover constraints, renames, visibility and boundary dates, counts, pagination, reassignment, missing and mismatched admin configuration, and private table access. Offline runs exercise PostgreSQL policies with simulated claims. Before release, repeat against local Supabase and test real anonymous, ordinary signed-in and admin requests through the Data API. Verify restricted writes by reading back rows, confirm hidden data and private objects stay inaccessible, and test revocation with a previously issued token. Test concurrent reassignment and insertion with separate sessions. Verify Workers cookie handling and cache isolation during integration.

## Backup and recovery

Before schema changes capture a recoverable snapshot and verify retention and restore options for the selected plan. Protect exports and the private configuration. Back up the database, relevant Auth state and R2 objects independently, recording matching recovery times. Rehearse restoration in isolation. Verify migration versions, row counts, foreign keys, RLS and grants, the admin UID mapping and media keys before serving traffic. Keep admin access disabled until restored identities and server settings agree. Use a reviewed forward repair or a tested restore for failures.
