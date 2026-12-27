import "server-only";

import { AwsClient } from "aws4fetch";

const objectKey = /^(products|offers|catalogues|covers|logos)\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(webp|pdf)$/;

export type StoredPhoto = { image_path: string | null; image_url: string | null };

export function createR2Store() {
  const account = process.env.R2_ACCOUNT_ID?.trim().toLowerCase();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  if (!account || !/^[0-9a-f]{32}$/.test(account) || !bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)
    || !accessKeyId || !secretAccessKey) return null;

  const endpoint = new URL(process.env.R2_S3_ENDPOINT?.trim() || `https://${account}.r2.cloudflarestorage.com`);
  const allowedHosts = ["", ".eu", ".fedramp", ".us"].map(region => `${account}${region}.r2.cloudflarestorage.com`);
  if (endpoint.protocol !== "https:" || !allowedHosts.includes(endpoint.host) || endpoint.pathname !== "/"
    || endpoint.search || endpoint.hash || endpoint.username || endpoint.password) throw new Error("Invalid R2 S3 endpoint");

  const publicBase = process.env.R2_PUBLIC_BASE_URL?.trim();
  const base = publicBase ? new URL(publicBase) : null;
  if (base && (base.protocol !== "https:" || base.username || base.password || base.search || base.hash)) {
    throw new Error("Invalid public media base URL");
  }
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto", retries: 2 });

  function checkKey(key: string) {
    if (!objectKey.test(key) || (key.endsWith(".pdf") && !key.startsWith("catalogues/"))) throw new Error("Invalid media key");
  }

  async function request(key: string, method: "GET" | "PUT" | "DELETE", body?: ArrayBuffer, headers?: HeadersInit) {
    checkKey(key);
    return client.fetch(new URL(`/${bucket}/${key}`, endpoint), {
      method, body, headers, redirect: "manual", signal: AbortSignal.timeout(12_000),
    });
  }

  return {
    hasPublicUrl: Boolean(base),
    publicUrl(key: string) {
      checkKey(key);
      return base ? new URL(`${base.pathname.replace(/\/+$/, "")}/${key}`, base).href : null;
    },
    get(key: string) {
      return request(key, "GET");
    },
    async put(key: string, body: ArrayBuffer, contentType: "image/webp" | "application/pdf") {
      const response = await request(key, "PUT", body, {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      });
      await response.body?.cancel().catch(() => undefined);
      if (!response.ok) throw new Error(`R2 upload failed (HTTP ${response.status})`);
    },
    async remove(key: string) {
      const response = await request(key, "DELETE");
      await response.body?.cancel().catch(() => undefined);
      if (!response.ok && response.status !== 404) throw new Error(`R2 deletion failed (HTTP ${response.status})`);
    },
  };
}

export type R2Store = NonNullable<ReturnType<typeof createR2Store>>;
