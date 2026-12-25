import "server-only";

import { isAuthError, isAuthSessionMissingError } from "@supabase/supabase-js";

const safeAuthCodes = new Set([
  "invalid_credentials", "email_not_confirmed", "email_provider_disabled",
  "user_banned", "captcha_failed", "over_request_rate_limit", "validation_failed",
  "session_not_found", "refresh_token_not_found", "refresh_token_already_used",
]);

export function traceAdminAuth(event: string, details?: Record<string, boolean | number | string | undefined>) {
  if (process.env.ADMIN_AUTH_DIAGNOSTICS !== "1") return;
  const line = `[admin-auth] ${event}${details ? ` ${JSON.stringify(details)}` : ""}`;
  // React can replay development console calls in the browser.
  if (process.env.NODE_ENV === "development") process.stdout.write(`${line}\n`);
  else console.info(line);
}

// Supabase messages can include request data. Report only an allowlisted code and HTTP status.
export function authErrorDetails(error: unknown) {
  if (!isAuthError(error)) return { code: "unexpected" };
  return {
    code: isAuthSessionMissingError(error) ? "session_missing" :
      error.status === 0 ? "transport" :
      error.code && safeAuthCodes.has(error.code) ? error.code : "unlisted",
    status: typeof error.status === "number" ? error.status : undefined,
  };
}
