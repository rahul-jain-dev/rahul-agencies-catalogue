// Exercise the production lifecycle helpers with real R2 and an isolated PostgreSQL fixture.
import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";
import { resolve } from "node:path";

const [testBucket, lab] = process.argv.slice(2);
if (!testBucket || testBucket !== process.env.R2_BUCKET_NAME || !lab) {
  throw new Error("Pass the configured test bucket and the temporary PGlite prefix.");
}

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,export%20{}", shortCircuit: true };
    if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { createR2Store } = await import("../src/lib/storage/r2.ts");
const { writeProductPhoto, retireProductPhoto } = await import("../src/lib/admin/product-storage.ts");
hooks.deregister();

const store = createR2Store();
assert.ok(store?.hasPublicUrl);
const { PGlite } = createRequire(resolve(lab, "package.json"))("@electric-sql/pglite");
const db = new PGlite();
await db.exec(`create table products (id text primary key, price int check (price >= 0), image_path text, image_url text);
  insert into products values ('original', 10, null, null);
  create role product_writer nologin;
  grant insert on products to product_writer;
  alter table products enable row level security;`);

// Only the reference count call is adapted. The SQL and all R2 requests are real.
const client = {
  from: () => ({
    select: () => ({
      eq: async (_column, key) => {
        const { rows } = await db.query("select count(*)::int as count from products where image_path = $1", [key]);
        return { count: rows[0].count, error: null };
      },
    }),
  }),
};
const bytes = Uint8Array.from(Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvA4AAEAfQqvrWo4CBiOh/AAA=", "base64")).buffer;
const keys = new Set();

async function assertObject(key, status) {
  const response = await store.get(key);
  await response.body?.cancel();
  assert.equal(response.status, status);
}

function write(price, onUpload) {
  return writeProductPhoto(store, bytes, "isolated-test-product", async photo => {
    keys.add(photo.image_path);
    await assertObject(photo.image_path, 200);
    onUpload?.(photo);
    try {
      const { rows } = await db.query("update products set price = $1, image_path = $2, image_url = $3 where id = $4 returning id",
        [price, photo.image_path, photo.image_url, "original"]);
      return { data: rows[0], error: null };
    } catch (error) {
      return { data: null, error: { code: error.code } };
    }
  });
}

try {
  let deniedKey;
  const denied = await writeProductPhoto(store, bytes, "isolated-rls-denial", async photo => {
    deniedKey = photo.image_path;
    keys.add(deniedKey);
    await assertObject(deniedKey, 200);
    await db.exec("begin; set local role product_writer;");
    try {
      await db.query("insert into products values ('denied', 92, $1, $2)", [photo.image_path, photo.image_url]);
      return { data: { id: "denied" }, error: null };
    } catch (error) {
      assert.match(error.message, /row-level security/);
      return { data: null, error: { code: error.code } };
    } finally {
      await db.exec("rollback;");
    }
  });
  assert.equal(denied.result?.error?.code, "42501");
  await assertObject(deniedKey, 404);
  console.log("PostgreSQL row security rejected the insert with 42501 and the new R2 object was deleted.");

  let original;
  assert.ok((await write(10, photo => { original = photo; })).result?.data);
  await db.query("insert into products values ('shared', 10, $1, $2)", [original.image_path, original.image_url]);

  let rejected;
  assert.equal((await write(-1, photo => { rejected = photo; })).result?.error.code, "23514");
  await assertObject(rejected.image_path, 404);
  assert.equal((await db.query("select image_path from products where id = 'original'")).rows[0].image_path, original.image_path);
  await assertObject(original.image_path, 200);
  console.log("Failed SQL save removed the new R2 image and kept the previously linked image.");

  let replacement;
  assert.ok((await write(11, photo => { replacement = photo; })).result?.data);
  assert.equal((await db.query("select image_path from products where id = 'original'")).rows[0].image_path, replacement.image_path);
  assert.equal(await retireProductPhoto(client, store, original), undefined);
  await assertObject(original.image_path, 200);
  await db.exec("delete from products where id = 'shared'");
  assert.equal(await retireProductPhoto(client, store, original), undefined);
  await assertObject(original.image_path, 404);
  await assertObject(replacement.image_path, 200);
  await db.exec("delete from products where id = 'original'");
  assert.equal(await retireProductPhoto(client, store, replacement), undefined);
  await assertObject(replacement.image_path, 404);
  console.log("Replacement kept a shared R2 object until the last SQL reference was gone. Product deletion retired the replacement.");
} finally {
  const results = await Promise.allSettled([...keys].map(key => store.remove(key)));
  const remaining = [...keys].filter((_, index) => results[index].status === "rejected");
  await db.close();
  assert.deepEqual(remaining, [], "Disposable keys needing R2 cleanup");
}
