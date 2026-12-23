// Optional offline PostgreSQL checks. This runner has no database URL or network client.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

if (!process.argv[2]) {
  throw new Error("Pass the temporary npm prefix described in docs/DATABASE.md");
}
const requireFromLab = createRequire(resolve(process.argv[2], "package.json"));
const { PGlite } = requireFromLab("@electric-sql/pglite");
const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

// Only the Auth columns and claim accessors referenced in these tests.
// Simulate broad initial API grants to exercise the migration's revocations.
const fixtures = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (
    id uuid primary key,
    email text,
    email_confirmed_at timestamptz,
    deleted_at timestamptz,
    banned_until timestamptz
  );
  create function auth.jwt() returns jsonb language sql stable as $$
    select current_setting('request.jwt.claims', true)::jsonb
  $$;
  create function auth.uid() returns uuid language sql stable as $$
    select (auth.jwt()->>'sub')::uuid
  $$;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

const migrations = readdirSync(new URL("migrations/", root))
  .filter((name) => name.endsWith(".sql"))
  .sort();
const brief = read("../docs/PROJECT_BRIEF.md").split("## Initial exact seed list")[1];
const expected = Array.from(brief.matchAll(/^\d+\. (.+)$/gm), (match) => match[1]);
assert.equal(expected.length, 78);

for (const mode of ["migrations", "bootstrap"]) {
  const db = new PGlite();
  try {
    await db.exec(fixtures);
    if (mode === "migrations") {
      for (const name of migrations) {
        await db.exec(`begin;\n${read("migrations/" + name)}\ncommit;`);
      }
    } else {
      await db.exec(read("schema.sql"));
    }

    await db.exec(read("migrations/20261224000300_seed.sql"));
    const { rows } = await db.query(`
      select name from (
        select id, name from public.categories
        union all select id, name from public.brands
      ) seeds order by id
    `);
    assert.deepEqual(rows.map((row) => row.name), expected);
    await db.exec(read("tests/security.sql"));
    const result = await db.query(`
      select not exists (select from public.products)
        and not exists (select from public.company_catalogues)
        and not exists (select from public.offers)
        and not exists (select from catalogue_private.admin_config)
        and not exists (select from auth.users) as rolled_back
    `);
    assert.equal(result.rows[0].rolled_back, true);
    console.log(mode, "passed seed replay, brief comparison, security tests and rollback");
  } finally {
    await db.close();
  }
}
