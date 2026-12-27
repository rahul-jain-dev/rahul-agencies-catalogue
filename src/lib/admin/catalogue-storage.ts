import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { CatalogueSource } from "@/lib/admin/catalogues";
import { catalogueCover, catalogueImage, cataloguePdfLimitMessage, cataloguePdfMaxBytes, isCataloguePdf } from "@/lib/media/catalogue-media";
import { isStillWebP } from "@/lib/media/webp";
import { createR2Store, type R2Store } from "@/lib/storage/r2";

export const catalogueMediaColumns = "file_type,file_url,file_path,cover_url,cover_path";
export type CatalogueMedia = {
  file_type: CatalogueSource;
  file_url: string;
  file_path: string | null;
  cover_url: string | null;
  cover_path: string | null;
};
type MediaKind = "pdf" | "image" | "cover";
type Upload = { kind: MediaKind; bytes: ArrayBuffer; contentType: "application/pdf" | "image/webp" };
type MediaObject = { key: string; url: string };

export async function prepareCatalogueUpload(file: FormDataEntryValue | null, kind: MediaKind) {
  if (file === null) return {};
  const contentType = kind === "pdf" ? "application/pdf" : "image/webp";
  const imageProfile = kind === "cover" ? catalogueCover : catalogueImage;
  const maxBytes = kind === "pdf" ? cataloguePdfMaxBytes : imageProfile.maxBytes;
  if (kind === "pdf" && file instanceof File && file.size > maxBytes) return { message: cataloguePdfLimitMessage };

  const message = kind === "pdf" ? "Choose a valid PDF file, or use an external HTTPS link."
    : `Choose a valid ${kind === "cover" ? "cover" : "catalogue image"} as WebP up to ${imageProfile.maxDimension}px and ${maxBytes / 1000} KB.`;
  if (!(file instanceof File) || file.type !== contentType || file.size === 0 || file.size > maxBytes) return { message };

  const bytes = await file.arrayBuffer();
  const valid = kind === "pdf" ? isCataloguePdf(bytes) : isStillWebP(bytes, imageProfile.maxDimension, maxBytes);
  return valid ? { upload: { kind, bytes, contentType } satisfies Upload } : { message };
}

export function getCatalogueStorage() {
  try {
    const store = createR2Store();
    return store?.hasPublicUrl ? store : null;
  } catch {
    console.error("Catalogue media configuration is invalid.");
    return null;
  }
}

export async function putCatalogueObject(store: R2Store, upload: Upload, attempted: string[]): Promise<MediaObject> {
  const folder = upload.kind === "cover" ? "covers" : "catalogues";
  const extension = upload.kind === "pdf" ? "pdf" : "webp";
  const key = `${folder}/${crypto.randomUUID()}.${extension}`;
  const url = store.publicUrl(key);
  if (!url) throw new Error("Missing catalogue media URL.");
  // Keep the key even if the PUT response is lost.
  attempted.push(key);
  await store.put(key, upload.bytes, upload.contentType);
  return { key, url };
}

export async function discardCatalogueObjects(store: R2Store, keys: string[]) {
  const results = await Promise.all(keys.map(key => discardCatalogueObject(store, key)));
  return results.every(Boolean);
}

async function discardCatalogueObject(store: R2Store, key: string) {
  try {
    await store.remove(key);
    return true;
  } catch {
    console.error("R2 catalogue cleanup needs retry", { key });
    return false;
  }
}

const mediaKey = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function isManagedCatalogueUrl(store: R2Store | null, url: string) {
  if (!store) return false;
  const address = new URL(url);
  const match = /\/(catalogues|covers)\/([a-f0-9-]+)\.(pdf|webp)$/.exec(address.pathname);
  if (!match || !mediaKey.test(match[2]) || (match[1] === "covers" && match[3] === "pdf")) return false;
  address.search = "";
  address.hash = "";
  return store.publicUrl(match[0].slice(1)) === address.href;
}

export async function retireCatalogueMedia(client: SupabaseClient, store: R2Store | null,
  previous: CatalogueMedia, { document, cover }: { document: boolean; cover: boolean }) {
  const objects = [];
  if (document && previous.file_type !== "link") {
    objects.push({ key: previous.file_path, url: previous.file_url, column: "file_path",
      folder: "catalogues", extension: previous.file_type === "pdf" ? "pdf" : "webp" });
  }
  if (cover && (previous.cover_path || previous.cover_url)) {
    objects.push({ key: previous.cover_path, url: previous.cover_url, column: "cover_path", folder: "covers", extension: "webp" });
  }

  const results = await Promise.all(objects.map(async ({ key, url, column, folder, extension }) => {
    const [prefix, filename, extra] = key?.split("/") ?? [];
    if (!store || !key || !url || prefix !== folder || extra !== undefined || !filename?.endsWith(`.${extension}`)
      || !mediaKey.test(filename.slice(0, -(extension.length + 1))) || store.publicUrl(key) !== url) {
      console.error("Previous catalogue media was left in storage", { key });
      return false;
    }
    try {
      // Each path slot has its own database-enforced prefix. Also check URL references,
      // including external catalogue links pointing to a previously uploaded object.
      const escapedUrl = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const references = await Promise.all([
        client.from("company_catalogues").select("id", { count: "exact", head: true }).eq(column, key),
        client.from("company_catalogues").select("id", { count: "exact", head: true })
          .filter("file_url", "match", `^${escapedUrl}([?#]|$)`),
        client.from("company_catalogues").select("id", { count: "exact", head: true }).eq("cover_url", url),
      ]);
      if (references.some(result => result.count !== null && result.count > 0)) return true;
      if (references.every(result => !result.error && result.count === 0)) return discardCatalogueObject(store, key);
    } catch {
      // Keep the object whenever remaining references cannot be determined.
    }
    console.error("R2 catalogue reference check needs retry", { key });
    return false;
  }));
  if (results.some(ok => !ok)) return "Previous catalogue media still needs storage cleanup.";
}
