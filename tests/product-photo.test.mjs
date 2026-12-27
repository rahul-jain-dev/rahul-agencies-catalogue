import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === "./product-photo" ? "./product-photo.ts" : specifier, context);
  },
});
const { isProductWebP } = await import("../src/lib/media/webp.ts");
hooks.deregister();

// Still 4×3 WebPs with alpha, encoded using libwebp.
const extended = "UklGRl4AAABXRUJQVlA4WAoAAAAQAAAAAwAAAgAAQUxQSAoAAAABB1DAiAhERP8DVlA4IC4AAADQAQCdASoEAAMAAUAmJaACdLoB+AADsAD+6Wkf+dg2Jdrxz/+oM+QZ8gz9PAAA";
const lossless = "UklGRh4AAABXRUJQVlA4TBEAAAAvA4AAEAfQqvrWo4CBiOh/AAA=";
const decode = (base64 = extended) => Uint8Array.from(Buffer.from(base64, "base64"));

test("recognizes alpha WebP in lossless and extended lossy layouts", () => {
  assert.equal(isProductWebP(decode().buffer), true);
  assert.equal(isProductWebP(decode(lossless).buffer), true);
});

test("accepts a framed color profile and rejects a malformed profile header", () => {
  const source = Buffer.from(decode());
  const chunk = Buffer.alloc(8 + 128);
  chunk.write("ICCP");
  chunk.writeUInt32LE(128, 4);
  chunk.writeUInt32BE(128, 8);
  chunk.write("acsp", 8 + 36);
  const profiled = Buffer.concat([source.subarray(0, 30), chunk, source.subarray(30)]);
  profiled[20] |= 0x20;
  profiled.writeUInt32LE(profiled.length - 8, 4);
  assert.equal(isProductWebP(Uint8Array.from(profiled).buffer), true);
  profiled[30 + 8 + 36] = 0;
  assert.equal(isProductWebP(Uint8Array.from(profiled).buffer), false);
});

test("rejects non-WebP, corrupt framing, oversized files and appended bytes", () => {
  const corrupt = decode();
  corrupt[4]--;
  const extra = new Uint8Array(decode().length + 1);
  extra.set(decode());
  for (const buffer of [new ArrayBuffer(150_001), Uint8Array.of(0xff, 0xd8, 0xff).buffer,
    corrupt.buffer, extra.buffer, decode().slice(0, -2).buffer]) {
    assert.equal(isProductWebP(buffer), false);
  }
});

test("rejects animation, metadata and oversized canvas dimensions", () => {
  for (const flags of [0x02, 0x08, 0x20]) {
    const animatedOrMetadata = decode();
    animatedOrMetadata[20] |= flags;
    assert.equal(isProductWebP(animatedOrMetadata.buffer), false);
  }
  const oversized = decode(lossless);
  const width = new DataView(oversized.buffer);
  width.setUint32(21, (width.getUint32(21, true) & ~0x3fff) | 800, true);
  assert.equal(isProductWebP(oversized.buffer), false);
});
