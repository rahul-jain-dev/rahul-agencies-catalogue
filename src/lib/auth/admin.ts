import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
import { createRequestSupabase } from "@/lib/supabase/server";
import { authErrorDetails, traceAdminAuth } from "./diagnostics";

const adminConfig = z.object({
  id: z.uuid(),
  email: z.email(),
});

export function getAdminConfig() {
  const result = adminConfig.safeParse({
    id: process.env.ADMIN_USER_ID?.trim().toLowerCase(),
    email: process.env.ADMIN_EMAIL?.trim().toLowerCase(),
  });
  return result.success ? result.data : null;
}

export async function verifyAdmin(client: SupabaseClient, accessToken?: string) {
  const stage = accessToken ? "identity" : "session";
  const config = getAdminConfig();
  if (!config) {
    traceAdminAuth(`${stage}.configuration_unavailable`);
    return null;
  }

  const result = await client.auth.getUser(accessToken).catch((cause: unknown) => {
    traceAdminAuth(`${stage}.lookup_exception`, authErrorDetails(cause));
    return null;
  });
  if (!result) return null;

  const { data: { user }, error } = result;
  if (error) {
    traceAdminAuth(`${stage}.lookup_rejected`, authErrorDetails(error));
    return null;
  }
  const banned = Boolean(user?.banned_until && Date.parse(user.banned_until) > Date.now());
  const uidMatches = user?.id === config.id;
  const emailMatches = user?.email?.trim().toLowerCase() === config.email;
  if (!user?.email_confirmed_at || user.is_anonymous || banned || !uidMatches || !emailMatches) {
    traceAdminAuth(`${stage}.identity_rejected`, {
      emailConfirmed: Boolean(user?.email_confirmed_at),
      anonymous: Boolean(user?.is_anonymous),
      banned,
      uidMatches,
      emailMatches,
    });
    return null;
  }

  traceAdminAuth(`${stage}.verified`);
  return user;
}

export const getAdmin = cache(async () => {
  const request = await createRequestSupabase();
  if (!request) return null;

  const user = await verifyAdmin(request.client);
  return user ? { user, ...request } : null;
});

export async function requireAdmin() {
  // Defer sign-in decisions to requests, including builds without runtime credentials.
  await connection();
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
