const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

function isLoopbackHostname(hostWithPort: string): boolean {
  try {
    const hostname = new URL(`http://${hostWithPort}`).hostname.toLowerCase();
    return LOOPBACK_HOSTS.has(hostname);
  } catch {
    return false;
  }
}

/**
 * Validates that a state-changing request's Origin matches the request host and
 * scheme. Rejects spoofed x-forwarded-host/proto headers while allowing local
 * loopback HTTP when a dev proxy (e.g. wrangler dev) injects x-forwarded-proto: https.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }

  const url = new URL(request.url);
  const directHost = (request.headers.get("host") || url.host).toLowerCase();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();

  // Only trust x-forwarded-host when the direct host is loopback (behind a local/reverse proxy)
  // or when it already agrees with the direct host.
  const effectiveHost =
    forwardedHost && (forwardedHost === directHost || isLoopbackHostname(directHost))
      ? forwardedHost
      : directHost;

  if (forwardedHost && forwardedHost !== effectiveHost) return false;
  if (originUrl.host.toLowerCase() !== effectiveHost) return false;

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (originUrl.protocol === "https:") {
    return url.protocol === "https:" || forwardedProto === "https";
  }

  if (originUrl.protocol === "http:") {
    return url.protocol === "http:" && LOOPBACK_HOSTS.has(originUrl.hostname.toLowerCase());
  }

  return false;
}
