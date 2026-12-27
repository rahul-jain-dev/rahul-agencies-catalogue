// Run explicitly with the name of a disposable test bucket. Never prints credentials.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const expectedBucket = process.argv[2];
if (!expectedBucket || expectedBucket !== process.env.R2_BUCKET_NAME) {
  throw new Error("Pass the configured disposable bucket name explicitly.");
}
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    // The real adapter is imported outside Next.js in this server-side script.
    if (specifier === "server-only") return { url: "data:text/javascript,export%20{}", shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
const { createR2Store } = await import("../src/lib/storage/r2.ts");
hooks.deregister();

const store = createR2Store();
assert.ok(store?.hasPublicUrl, "Configure the R2 credentials and R2_PUBLIC_BASE_URL.");
const key = `products/${crypto.randomUUID()}.webp`;
const bytes = Uint8Array.from(Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvA4AAEAfQqvrWo4CBiOh/AAA=", "base64"));
const publicUrl = store.publicUrl(key);

try {
  await store.put(key, bytes.buffer, "image/webp");
  console.log("Signed R2 PUT succeeded.");

  const privateRead = await store.get(key);
  assert.equal(privateRead.status, 200);
  assert.deepEqual(new Uint8Array(await privateRead.arrayBuffer()), bytes);
  console.log("Signed R2 GET returned the uploaded WebP bytes.");

  const publicRead = await fetch(publicUrl, { redirect: "error", signal: AbortSignal.timeout(12_000) });
  assert.equal(publicRead.status, 200);
  assert.match(publicRead.headers.get("content-type"), /^image\/webp\b/);
  assert.deepEqual(new Uint8Array(await publicRead.arrayBuffer()), bytes);
  console.log("Public HTTPS GET returned the uploaded WebP bytes.");
} finally {
  try {
    await store.remove(key);
    const deleted = await store.get(key);
    await deleted.body?.cancel();
    assert.equal(deleted.status, 404);
    console.log("Signed DELETE verified by a subsequent signed GET returning 404.");
  } catch (error) {
    console.error("Disposable object cleanup needs verification:", key);
    throw error;
  }
}
