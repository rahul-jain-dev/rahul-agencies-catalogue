export const ISOLATED_TEST_TARGETS = Object.freeze({
  supabaseProjectRef: "bjaoiwzjwralktrncked",
  supabaseUrl: "https://bjaoiwzjwralktrncked.supabase.co",
  r2BucketName: "rahul-agencies-media-test",
  r2PublicBaseUrl: "https://pub-baead94ab66446998ebe9b593f07e0cf.r2.dev",
  adminEmail: "test-admin@example.com",
});

export const FORBIDDEN_DEV_TARGETS = Object.freeze({
  supabaseProjectRef: "xfwsppmicankbaclrxnj",
  r2BucketName: "rahul-agencies-media-dev",
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isPlaceholder(value) {
  return !value || value.trim().startsWith("<") || value.includes("REPLACE_WITH");
}

/**
 * Verifies that the active environment points exclusively to the isolated
 * integration test resources and never to the development Supabase project or R2 bucket.
 */
export function assertIsolatedTestEnvironment(env = process.env, options = {}) {
  const { requireR2Credentials = true } = options;
  const errors = [];

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  if (supabaseUrl.includes(FORBIDDEN_DEV_TARGETS.supabaseProjectRef)) {
    errors.push(`Refusing to run against development Supabase project (${FORBIDDEN_DEV_TARGETS.supabaseProjectRef}).`);
  } else if (supabaseUrl !== ISOLATED_TEST_TARGETS.supabaseUrl) {
    errors.push(`NEXT_PUBLIC_SUPABASE_URL must equal ${ISOLATED_TEST_TARGETS.supabaseUrl}.`);
  }

  const r2Bucket = env.R2_BUCKET_NAME?.trim() ?? "";
  if (r2Bucket === FORBIDDEN_DEV_TARGETS.r2BucketName) {
    errors.push(`Refusing to run against development R2 bucket (${FORBIDDEN_DEV_TARGETS.r2BucketName}).`);
  } else if (r2Bucket !== ISOLATED_TEST_TARGETS.r2BucketName) {
    errors.push(`R2_BUCKET_NAME must equal ${ISOLATED_TEST_TARGETS.r2BucketName}.`);
  }

  const r2PublicBaseUrl = env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, "") ?? "";
  if (r2PublicBaseUrl !== ISOLATED_TEST_TARGETS.r2PublicBaseUrl) {
    errors.push(`R2_PUBLIC_BASE_URL must equal ${ISOLATED_TEST_TARGETS.r2PublicBaseUrl}.`);
  }

  const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase() ?? "";
  if (adminEmail !== ISOLATED_TEST_TARGETS.adminEmail) {
    errors.push(`ADMIN_EMAIL must equal ${ISOLATED_TEST_TARGETS.adminEmail}.`);
  }

  const adminUserId = env.ADMIN_USER_ID?.trim() ?? "";
  if (!UUID_RE.test(adminUserId)) {
    errors.push("ADMIN_USER_ID must be a valid UUID for the isolated test administrator.");
  }

  if (requireR2Credentials) {
    if (isPlaceholder(env.R2_ACCESS_KEY_ID)) {
      errors.push("R2_ACCESS_KEY_ID must be set to a bucket-scoped R2 credential (not a placeholder).");
    }
    if (isPlaceholder(env.R2_SECRET_ACCESS_KEY)) {
      errors.push("R2_SECRET_ACCESS_KEY must be set to a bucket-scoped R2 credential (not a placeholder).");
    }
  }

  if (errors.length > 0) {
    throw new Error(`Isolated test environment check failed:\n- ${errors.join("\n- ")}`);
  }
}
