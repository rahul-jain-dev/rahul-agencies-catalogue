// Run against a local build of this workspace with no browser session.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const base = new URL(process.argv[2] || "http://127.0.0.1:3000");
assert.equal(base.hostname, "127.0.0.1", "Use a local test server.");
const endpoint = new URL("/admin/products", base);
const require = createRequire(import.meta.url);
const { encodeReply } = require("next/dist/compiled/react-server-dom-turbopack/client.node");
const { node } = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8"));
const upload = new FormData();
upload.set("photo", new File(["rejected before validation"], "test.webp", { type: "image/webp" }));

for (const [action, argument] of [
  ["saveProduct", upload],
  ["changeProduct", { intent: "delete", id: crypto.randomUUID(), updated_at: new Date().toISOString() }],
]) {
  const [id] = Object.entries(node).find(([, value]) => value.exportedName === action);
  const reply = await fetch(endpoint, {
    method: "POST",
    headers: { "Next-Action": id, Accept: "text/x-component", Origin: base.origin },
    body: await encodeReply([argument]),
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
  });
  assert.match(reply.headers.get("x-action-redirect") || "", /^\/admin\/login;/, action);
  assert.ok(reply.status === 200 || reply.status === 303, action);
  await reply.body?.cancel();
  console.log(`Anonymous ${action} was redirected to sign-in.`);
}
