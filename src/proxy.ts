import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authCookieOptions, getSupabaseConfig } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();

  if (config) {
    const supabase = createServerClient(config.url, config.key, {
      cookieOptions: authCookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(changes, headers) {
          for (const { name, value, options } of changes) {
            if (options.maxAge === 0) request.cookies.delete(name);
            else request.cookies.set(name, value);
          }

          const nextResponse = NextResponse.next({ request });
          for (const cookie of response.cookies.getAll()) {
            nextResponse.cookies.set(cookie);
          }
          for (const { name, value, options } of changes) {
            nextResponse.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(headers)) {
            nextResponse.headers.set(name, value);
          }
          response = nextResponse;
        },
      },
    });

    // Refresh the session for both Server Components and the browser.
    // Protected code independently verifies the user with Supabase Auth.
    await supabase.auth.getClaims();
  }

  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export const config = { matcher: ["/admin/:path*"] };
