"use client";

import { createBrowserClient } from "@supabase/ssr";
import { authCookieOptions, getSupabaseConfig } from "./config";

export function createBrowserSupabase() {
  const config = getSupabaseConfig();
  if (!config) throw new Error("Supabase configuration is missing.");

  return createBrowserClient(config.url, config.key, {
    cookieOptions: authCookieOptions,
    auth: { detectSessionInUrl: false },
  });
}
