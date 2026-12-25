"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getAdminConfig, requireAdmin, verifyAdmin } from "@/lib/auth/admin";
import { authErrorDetails, traceAdminAuth } from "@/lib/auth/diagnostics";
import { createRequestSupabase } from "@/lib/supabase/server";

type FormState = { message?: string; field?: "email" | "password" };

const credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1).max(1024),
});

const invalidLogin = { message: "Unable to sign in. Check your email and password." };
const unavailable = { message: "Sign-in is currently unavailable. Try again later." };

export async function signInAdmin(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  traceAdminAuth("form.received");
  const input = credentials.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!input.success) {
    traceAdminAuth("form.invalid");
    if (input.error.issues.some(({ path }) => path[0] === "email")) {
      return { message: "Enter a valid email address.", field: "email" };
    }
    return { message: "Enter a password of up to 1024 characters.", field: "password" };
  }

  const admin = getAdminConfig();
  const request = await createRequestSupabase();
  if (!admin || !request) {
    traceAdminAuth("configuration.unavailable", {
      adminConfigured: Boolean(admin), supabaseConfigured: Boolean(request),
    });
    return unavailable;
  }
  if (input.data.email !== admin.email) {
    traceAdminAuth("identity.submitted_email_mismatch");
    return invalidLogin;
  }

  const { data, error } = await request.client.auth.signInWithPassword(input.data).catch((cause: unknown) => {
    traceAdminAuth("password.exception", authErrorDetails(cause));
    return { data: null, error: null };
  });
  if (error) {
    traceAdminAuth("password.rejected", authErrorDetails(error));
    if (error.status === 429) {
      return { message: "Too many sign-in attempts. Wait a moment and try again." };
    }
    if (!error.status || error.status >= 500) {
      return unavailable;
    }
    return invalidLogin;
  }

  if (!data) return unavailable;
  const accessToken = data.session?.access_token;
  if (!accessToken) {
    traceAdminAuth("password.session_missing");
    return unavailable;
  }

  traceAdminAuth("password.accepted");
  // Verify the session issued by this password request before publishing its cookies.
  if (!(await verifyAdmin(request.client, accessToken))) {
    await request.client.auth.signOut({ scope: "local" });
    return invalidLogin;
  }

  if (!request.hasPendingCookieWrite()) {
    traceAdminAuth("cookie.not_staged");
    await request.client.auth.signOut({ scope: "local" });
    return unavailable;
  }
  try {
    request.commitCookies();
  } catch {
    traceAdminAuth("cookie.write_failed");
    throw new Error("Unable to write the admin session cookie.");
  }
  traceAdminAuth("cookie.committed");
  redirect("/admin");
}

export async function signOutAdmin(): Promise<FormState> {
  const { client, commitCookies } = await requireAdmin();
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) return { message: "Unable to sign out. Try again." };

  commitCookies();
  redirect("/admin/login");
}
