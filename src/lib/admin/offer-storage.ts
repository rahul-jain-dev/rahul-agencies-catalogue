import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  OFFER_POSTER_DIMENSION, OFFER_POSTER_MAX_BYTES, OFFER_POSTER_TYPE, offerPosterLimitMessage,
} from "@/lib/media/offer-poster";
import { isStillWebP } from "@/lib/media/webp";
import { createR2Store, type R2Store } from "@/lib/storage/r2";

export const offerMediaColumns = "image_url,image_path";
export type OfferMedia = { image_url: string | null; image_path: string | null };

const offerKey = /^offers\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp$/;

export async function prepareOfferPoster(file: FormDataEntryValue | null) {
  if (file === null) return {};
  if (!(file instanceof File) || file.type !== OFFER_POSTER_TYPE || file.size === 0 || file.size > OFFER_POSTER_MAX_BYTES) {
    return { message: offerPosterLimitMessage };
  }
  const bytes = await file.arrayBuffer();
  return isStillWebP(bytes, OFFER_POSTER_DIMENSION, OFFER_POSTER_MAX_BYTES)
    ? { upload: bytes }
    : { message: offerPosterLimitMessage };
}

export function getOfferStorage() {
  try {
    const store = createR2Store();
    return store?.hasPublicUrl ? store : null;
  } catch {
    console.error("Offer media configuration is invalid.");
    return null;
  }
}

export async function putOfferPoster(store: R2Store, bytes: ArrayBuffer, attempted: string[]): Promise<OfferMedia> {
  const key = `offers/${crypto.randomUUID()}.webp`;
  const url = store.publicUrl(key);
  if (!url) throw new Error("Missing offer poster URL.");
  attempted.push(key);
  await store.put(key, bytes, OFFER_POSTER_TYPE);
  return { image_path: key, image_url: url };
}

export async function discardOfferObject(store: R2Store, key: string) {
  try {
    await store.remove(key);
    return true;
  } catch {
    console.error("R2 offer poster cleanup needs retry", { key });
    return false;
  }
}

export async function retireOfferPoster(client: SupabaseClient, store: R2Store | null, previous: OfferMedia) {
  const key = previous.image_path;
  const url = previous.image_url;
  if (!key && !url) return undefined;
  if (!store || !key || !url || !offerKey.test(key) || store.publicUrl(key) !== url) {
    console.error("Previous offer poster was left in storage", { key });
    return "Previous offer poster was outside managed storage and left untouched.";
  }

  try {
    const references = await Promise.all([
      client.from("offers").select("id", { count: "exact", head: true }).eq("image_path", key),
      client.from("offers").select("id", { count: "exact", head: true }).eq("image_url", url),
    ]);
    if (references.some(result => result.count !== null && result.count > 0)) return undefined;
    if (references.every(result => !result.error && result.count === 0)) {
      if (await discardOfferObject(store, key)) return undefined;
    }
  } catch {
    // Keep the object whenever remaining references cannot be determined.
  }
  console.error("R2 offer poster reference check needs retry", { key });
  return "Previous offer poster still needs storage cleanup.";
}
