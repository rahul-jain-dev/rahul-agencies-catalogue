<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Rahul Agencies project instructions

Read `docs/PROJECT_BRIEF.md`, `docs/UI_SPECIFICATION.md`, and `docs/DEVELOPMENT_PLAN.md` before each phase. These supersede former project drafts. If a conflict or new architectural decision arises, report it before implementation.

- Work one approved phase at a time. Inspect current files, git status, dependencies and tests; do not overwrite unrelated edits. No implementation outside the active phase. Keep diffs small and use existing package lock; do not silently change framework versions, compatibility date, security override or CI defaults. Consult installed Next.js docs/current official references where needed.
- Never create fake production data or hardcode counts, prices, branding, admin credentials or addresses. Seed only exact 36 categories + exact 42 brands and default singleton store settings. No public cart/orders/login/admin links. All business content configurable in admin.
- TypeScript strict, App Router, small components, server components by default, client components only when needed, zod for input validation, shared accessible UI tokens and comboboxes. Avoid unrelated dependencies or large refactors. Mobile-first.
- Every protected action/route must independently authorize verified admin; RLS enforced for all tables. No trusting client-provided role or session; no service-role or storage secret in browser. No public mutations or uploads. Verify the configured Supabase admin user ID and normalized email. Align server environment variables with protected database authorization configuration and fail closed. Never bypass authorization to make a test pass.
- Postgres-backed pagination (24), search/filter and counts; no fetch-all catalog. Safe parameterized queries, normalized foreign keys and safe deletion/reassignment. Active date-aware offer queries. Clean storage lifecycle and validate media before accepting. R2 is storage, Supabase database/auth; maintain portable adapters. No external URL fetching unless explicitly designed and secured.
- Never read or print secrets unnecessarily. `.env.example` placeholders only; local env ignored. No cloud resources, real credentials, migrations against live project, push, paid plans, or deployments until user approves that operation. No `git reset --hard`, force-push, blanket delete or destructive schema operations. Report changes proposed for existing data.
- Run `npm run lint`, `npx tsc --noEmit`, `npm run build`, relevant focused tests, Worker build and preview when applicable; use Ubuntu CI for Windows limitations. Verify actual output; report failures and warnings, distinguish not-run from passed. Don't invent test results. Use real anon/admin/non-admin security tests before production. `npm audit` is supplemental, not proof of security.
- Return changed files, checks with evidence, assumptions, known limitations and next step. Stop at phase boundary. Request approval for commit/push/deploy and DB execution; no automatic stage transitions.
