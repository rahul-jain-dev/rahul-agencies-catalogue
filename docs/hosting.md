# Hosting compatibility

## Cloudflare Workers

`npm run build:worker` packages the Next.js build with OpenNext. After a successful build, `npm run preview:worker` serves it locally with Wrangler. The Wrangler configuration declares the Worker and its static asset binding. Supabase and R2 resources are deferred.

OpenNext supports Next.js 16, with limited native Windows support. Use the Ubuntu CI workflow or WSL for Worker packaging if it fails in PowerShell. Workers runs on workerd with Node.js compatibility. Verify runtime-specific APIs in Wrangler before introducing them. OpenNext documents experimental support for Next.js 16 Node middleware (`proxy.ts`). Future admin authorization must also run on the server when protected data is read or written.

The GitHub Actions workflow validates builds on Linux and has no deployment step. See [OpenNext compatibility](https://opennext.js.org/cloudflare) and the [Cloudflare Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/).

## AWS Lightsail

On a Node.js host, run `npm ci`, `npm run build`, and `npm start`. Application code has no dependency on Workers bindings. Keep future storage and platform integrations behind server-side modules so the application can continue to run on either host.

## Environment variables

Use `.env.local` for local Next.js values and the hosting platform's secret configuration for deployed server credentials. Values prefixed `NEXT_PUBLIC_` are public. Keep R2 access keys server-side.

## Build dependency compatibility

ESLint 9 matches the peer ranges of the Next.js lint plugins in the current lockfile. Revisit that pin when the plugins support ESLint 10. The scoped Terser override updates the version used by OpenNext's build tooling for [GHSA-6jpm-p5cq-9q44](https://github.com/advisories/GHSA-6jpm-p5cq-9q44). Remove the override when OpenNext resolves a patched version itself.
