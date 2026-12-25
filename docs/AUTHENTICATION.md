# Admin authentication

## Request and session handling

`/admin/login` accepts the configured administrator's email and password through a Server Action. Supabase Auth applies its sign-in limits to requests for that email. The action returns a generic rejection for incorrect credentials or an unauthorized identity. It uses the new session's access token to fetch the verified Auth user, then writes the staged session cookies before redirecting to `/admin`.

`src/proxy.ts` refreshes Supabase cookies on admin requests. Refreshed cookies go into both the current request and the response. Each protected page and action must call `requireAdmin()` before reading protected data or changing it. It uses `auth.getUser()` to verify the current Auth user and compares both the UID and normalized email with the server environment. Supabase RLS independently enforces the protected database configuration. Sign-out revokes the current session and clears its cookies.

Keep `ADMIN_USER_ID` and `ADMIN_EMAIL` server-side. Storefront requests should use an anonymous client so an admin session does not change public data visibility. Admin pages render dynamically, and admin responses use private, no-store cache control.

## Manual end-to-end verification

For a local trace, start the app with the diagnostics flag enabled. In PowerShell, run:

```powershell
$env:ADMIN_AUTH_DIAGNOSTICS = '1'
npm run dev
```

Use a private browser window and enter the password only in the local sign-in form. The terminal emits `[admin-auth]` events with allowlisted error codes, status numbers and verification flags. Keep browser request bodies and cookie values out of screenshots and bug reports.

1. Open `http://localhost:3000/admin` and confirm it redirects to `/admin/login`. Use the same hostname and port throughout the test.
2. Sign in with the provisioned admin. Confirm that `/admin` shows Overview and that opening `/admin/login` redirects back. Reload `/admin` and look for `session.verified` in the terminal. In the Network panel, check that `Cache-Control` contains `private` and `no-store` for the authenticated page.
3. Keep the browser session open past the access token lifetime configured in Auth. Reload `/admin` and verify it still opens and that the refresh response rotates the auth cookie. Repeat from a separate private window without cookies and verify that window remains signed out.
4. Select **Sign out**. Confirm the login screen opens, then reload a direct `/admin` URL and verify it redirects. A fresh request is the check for access after sign-out.
5. If a non-admin test account already exists, verify that its credentials are rejected at the form. To exercise the verified UID check with the provisioned account, temporarily override `ADMIN_USER_ID` in a separate local Next.js process with a different valid UUID, then try the real admin login there. Expect the same generic rejection, no new session cookie and a redirect on direct access to `/admin`. Restart that process with its original environment afterwards. This requires no changes to Supabase accounts or data.
6. Stop the development process and run `Remove-Item Env:ADMIN_AUTH_DIAGNOSTICS` to turn tracing off. For a Worker check, run `npm run build:worker` and `npm run preview:worker`, then repeat the browser checks at the port printed by Wrangler. Use `http://localhost` for local preview and HTTPS on a deployed host. To enable the same trace for local Wrangler only, run `npm run preview:worker -- --var ADMIN_AUTH_DIAGNOSTICS:1`.

| Last relevant event | Where to check |
| --- | --- |
| No `form.received` | Check whether the browser sent the login POST. If no request was sent, check browser form validation. If a POST was sent, check the Next.js terminal for a Server Action or origin error. |
| `form.invalid` or `configuration.unavailable` | Check the form validation message or the local Supabase and admin environment configuration. |
| `identity.submitted_email_mismatch` | Open `.env.local` privately and compare `ADMIN_EMAIL` with the intended user in Supabase Dashboard → Authentication → Users. Sign in with that Auth user's address and password. If the local configuration is stale, align `ADMIN_EMAIL` and `ADMIN_USER_ID` with the already-authorized account and restart Next.js. This check runs before Supabase password authentication. |
| `password.rejected`, `password.exception` or `password.session_missing` | Check the Auth provider, account confirmation and password, or server connectivity depending on the reported Auth code. |
| `identity.lookup_rejected` or `identity.identity_rejected` | Supabase accepted the password. Check the verified Auth record against the configured UID and normalized email, including confirmation and ban status. |
| `cookie.not_staged` or `cookie.write_failed` | The session could not be written to the response. |
| `cookie.committed`, followed by `session.lookup_rejected` on a fresh `/admin` request | Check whether the browser accepted the response cookie and sent it back to the same origin. A `session_missing` event before submitting the form is expected in a private window. |
| `session.verified` after reloading `/admin` | The server accepted the session cookie and verified the admin identity on a fresh request. |

OpenNext support for Next.js 16 Proxy is experimental. The Phase 3 Windows preview served the guarded routes and handled rejected sign-ins with no-store headers. Successful session rotation and logout with a provisioned account still require the browser checks above. See [OpenNext compatibility](https://opennext.js.org/cloudflare) and [Supabase SSR cookie handling](https://supabase.com/docs/guides/auth/server-side/nextjs).
