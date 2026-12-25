import "server-only";

import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const getAdminBranding = cache(async () => {
  const fallback = { store_name: "Store administration", logo_url: null };
  const config = getSupabaseConfig();
  if (!config) return fallback;

  const client = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
  const { data, error } = await client
    .from("store_settings")
    .select("store_name,logo_url")
    .maybeSingle<{ store_name: string; logo_url: string | null }>();

  return error || !data ? fallback : data;
});
