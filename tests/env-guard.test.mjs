import test from "node:test";
import assert from "node:assert/strict";
import { assertIsolatedTestEnvironment, ISOLATED_TEST_TARGETS, FORBIDDEN_DEV_TARGETS } from "./helpers/env-guard.mjs";

function validTestEnv() {
  return {
    NEXT_PUBLIC_SUPABASE_URL: ISOLATED_TEST_TARGETS.supabaseUrl,
    R2_BUCKET_NAME: ISOLATED_TEST_TARGETS.r2BucketName,
    R2_PUBLIC_BASE_URL: ISOLATED_TEST_TARGETS.r2PublicBaseUrl,
    ADMIN_EMAIL: ISOLATED_TEST_TARGETS.adminEmail,
    ADMIN_USER_ID: "11111111-1111-4111-8111-111111111111",
    R2_ACCESS_KEY_ID: "test-key-id",
    R2_SECRET_ACCESS_KEY: "test-secret-key",
  };
}

test("accepts isolated test environment", () => {
  assert.doesNotThrow(() => assertIsolatedTestEnvironment(validTestEnv()));
});

test("rejects development Supabase project", () => {
  const env = { ...validTestEnv(), NEXT_PUBLIC_SUPABASE_URL: `https://${FORBIDDEN_DEV_TARGETS.supabaseProjectRef}.supabase.co` };
  assert.throws(() => assertIsolatedTestEnvironment(env), /development Supabase project/);
});

test("rejects development R2 bucket", () => {
  const env = { ...validTestEnv(), R2_BUCKET_NAME: FORBIDDEN_DEV_TARGETS.r2BucketName };
  assert.throws(() => assertIsolatedTestEnvironment(env), /development R2 bucket/);
});

test("rejects placeholder R2 credentials when required", () => {
  const env = { ...validTestEnv(), R2_ACCESS_KEY_ID: "<REPLACE_WITH_BUCKET_SCOPED_R2_ACCESS_KEY_ID>" };
  assert.throws(() => assertIsolatedTestEnvironment(env), /bucket-scoped R2 credential/);
  assert.doesNotThrow(() => assertIsolatedTestEnvironment(env, { requireR2Credentials: false }));
});
