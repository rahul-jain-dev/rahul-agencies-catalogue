import "server-only";

import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authCookieOptions, getSupabaseConfig } from "./config";

export async function createRequestSupabase() {
  const config = getSupabaseConfig();
  if (!config) return null;

  const cookieStore = await cookies();
  const pendingCookies = new Map<string, Parameters<SetAllCookies>[0][number]>();
  const client = createServerClient(config.url, config.key, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(changes) {
        for (const change of changes) pendingCookies.set(change.name, change);
      },
    },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });

  return {
    client,
    hasPendingCookieWrite() {
      return [...pendingCookies.values()].some(({ value, options }) => Boolean(value) && options.maxAge !== 0);
    },
    // Server Actions commit only after sign-in or sign-out has been accepted.
    // Server Components use the current request cookies, refreshed by Proxy.
    commitCookies() {
      for (const { name, value, options } of pendingCookies.values()) {
        cookieStore.set(name, value, options);
      }
      pendingCookies.clear();
    },
  };
}
