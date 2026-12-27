import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isDefiniteProductRejection, productSaveError } from "@/lib/admin/product-save-error";
import { PRODUCT_PHOTO_TYPE } from "@/lib/media/product-photo";
import { createR2Store, type R2Store, type StoredPhoto } from "@/lib/storage/r2";

const productKey = /^products\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp$/;

export function getProductStorage() {
  try {
    const store = createR2Store();
    return store?.hasPublicUrl ? store : null;
  } catch {
    console.error("Product media configuration is invalid.");
    return null;
  }
}

export async function discardProductObject(store: R2Store, key: string) {
  try {
    await store.remove(key);
    return true;
  } catch {
    console.error("R2 product photo cleanup needs retry", { key });
    return false;
  }
}

type ProductWriteResult = { data: { id: string } | null; error: { code: string; message?: string } | null };

export async function writeProductPhoto(store: R2Store, bytes: ArrayBuffer, productId: string,
  commit: (photo: StoredPhoto) => PromiseLike<ProductWriteResult>) {
  const key = `products/${crypto.randomUUID()}.webp`;
  const url = store.publicUrl(key);
  if (!url) return { message: "The public media URL is unavailable." };
  try {
    await store.put(key, bytes, PRODUCT_PHOTO_TYPE);
  } catch {
    const discarded = await discardProductObject(store, key);
    return { message: discarded ? "Photo upload failed. Try saving again." : "Photo upload failed and storage cleanup needs attention." };
  }

  let result: ProductWriteResult | undefined;
  try {
    result = await commit({ image_path: key, image_url: url });
  } catch {
    // The database may have committed even when its response was lost.
  }
  if (result?.data && !result.error) return { result };
  if (result && (!result.error || isDefiniteProductRejection(result.error.code))) {
    if (await discardProductObject(store, key)) return { result };
    return { message: "The product was not saved and the uploaded photo still needs storage cleanup." };
  }

  const code = result?.error ? productSaveError(result.error).code : "UNKNOWN";
  console.error("Product photo save needs reconciliation", { key, productId, code });
  return { message: `The save could not be confirmed. Check the product list before retrying. The photo was kept for reconciliation. (DB ${code})` };
}

export async function retireProductPhoto(client: SupabaseClient, store: R2Store, photo: StoredPhoto) {
  const key = photo.image_path;
  if (!key && !photo.image_url) return undefined;
  if (!key || !productKey.test(key) || store.publicUrl(key) !== photo.image_url) {
    return "The previous photo is outside the configured media location and was left in storage.";
  }

  // New product photos always get unique keys. Also protect older rows that might share a key.
  try {
    const { error, count } = await client.from("products").select("id", { count: "exact", head: true })
      .eq("image_path", key);
    if (!error && count !== null) {
      if (count > 0 || await discardProductObject(store, key)) return undefined;
    } else {
      console.error("R2 product photo reference check needs retry", { key });
    }
  } catch {
    console.error("R2 product photo reference check needs retry", { key });
  }
  return "The product change was saved. The previous photo still needs storage cleanup.";
}
