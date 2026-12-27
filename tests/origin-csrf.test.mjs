import test from "node:test";
import assert from "node:assert/strict";
import { isSameOriginRequest } from "../src/lib/auth/origin.ts";

function makeRequest(url, headers = {}) {
  return new Request(url, { method: "POST", headers });
}

test("allows valid local Worker same-origin requests even with wrangler x-forwarded-proto: https", () => {
  const req = makeRequest("http://127.0.0.1:8787/admin/catalogues/save", {
    host: "127.0.0.1:8787",
    origin: "http://127.0.0.1:8787",
    "x-forwarded-proto": "https",
  });
  assert.equal(isSameOriginRequest(req), true);
});

test("allows valid production HTTPS same-origin requests (direct and behind TLS proxy)", () => {
  const direct = makeRequest("https://rahulagencies.example/admin/offers/save", {
    host: "rahulagencies.example",
    origin: "https://rahulagencies.example",
  });
  assert.equal(isSameOriginRequest(direct), true);

  const proxied = makeRequest("http://127.0.0.1:3000/admin/offers/save", {
    host: "127.0.0.1:3000",
    "x-forwarded-host": "rahulagencies.example",
    "x-forwarded-proto": "https",
    origin: "https://rahulagencies.example",
  });
  assert.equal(isSameOriginRequest(proxied), true);
});

test("rejects cross-origin requests", () => {
  const req = makeRequest("https://rahulagencies.example/admin/catalogues/save", {
    host: "rahulagencies.example",
    origin: "https://evil.example",
  });
  assert.equal(isSameOriginRequest(req), false);
});

test("rejects missing or malformed origins", () => {
  assert.equal(
    isSameOriginRequest(makeRequest("https://rahulagencies.example/admin/offers/save", { host: "rahulagencies.example" })),
    false
  );
  assert.equal(
    isSameOriginRequest(
      makeRequest("https://rahulagencies.example/admin/offers/save", {
        host: "rahulagencies.example",
        origin: "null",
      })
    ),
    false
  );
  assert.equal(
    isSameOriginRequest(
      makeRequest("https://rahulagencies.example/admin/offers/save", {
        host: "rahulagencies.example",
        origin: "not-a-valid-url",
      })
    ),
    false
  );
});

test("rejects spoofed forwarded host and protocol downgrade headers", () => {
  const spoofedHost = makeRequest("https://rahulagencies.example/admin/catalogues/save", {
    host: "rahulagencies.example",
    "x-forwarded-host": "evil.example",
    origin: "https://evil.example",
  });
  assert.equal(isSameOriginRequest(spoofedHost), false);

  const spoofedLoopbackHost = makeRequest("http://127.0.0.1:8787/admin/catalogues/save", {
    host: "127.0.0.1:8787",
    "x-forwarded-host": "evil.example",
    origin: "http://evil.example",
  });
  assert.equal(isSameOriginRequest(spoofedLoopbackHost), false);

  const spoofedProtoDowngrade = makeRequest("https://rahulagencies.example/admin/offers/save", {
    host: "rahulagencies.example",
    "x-forwarded-proto": "http",
    origin: "http://rahulagencies.example",
  });
  assert.equal(isSameOriginRequest(spoofedProtoDowngrade), false);
});
