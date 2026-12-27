"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { productFields, productVersion } from "@/lib/admin/products";
import { productSaveError } from "@/lib/admin/product-save-error";
import { getProductStorage, retireProductPhoto, writeProductPhoto } from "@/lib/admin/product-storage";
import { requireAdmin } from "@/lib/auth/admin";
import { PRODUCT_PHOTO_MAX_BYTES, PRODUCT_PHOTO_TYPE } from "@/lib/media/product-photo";
import { isProductWebP } from "@/lib/media/webp";
import type { StoredPhoto } from "@/lib/storage/r2";

const staleProduct = "This product has changed or is unavailable. Reload the list before retrying.";
const storageUnavailable = "Photo storage is unavailable. Check the R2 settings and try again.";

export async function saveProduct(form: FormData) {
  const { client } = await requireAdmin();
  const parsed = productFields.safeParse({
    name: form.get("name"), brand_id: form.get("brand_id"), category_id: form.get("category_id"),
    mrp: form.get("mrp"), selling_price: form.get("selling_price"), in_stock: form.get("in_stock") === "on",
  });
  if (!parsed.success) return { message: "Enter a product name, select a brand and category, and enter valid prices with up to two decimal places." };
  if (parsed.data.selling_price > parsed.data.mrp) return { message: "Selling price must be at most the MRP." };

  const id = z.uuid().safeParse(form.get("id"));
  const versionField = form.get("updated_at");
  const version = productVersion.shape.updated_at.safeParse(versionField);
  if (!id.success || (versionField !== null && !version.success)) return { message: "Invalid product details." };

  const photo = form.get("photo");
  const removePhoto = form.get("remove_photo") === "yes";
  if (photo !== null && (!(photo instanceof File) || photo.type !== PRODUCT_PHOTO_TYPE
    || photo.size === 0 || photo.size > PRODUCT_PHOTO_MAX_BYTES || removePhoto)) {
    return { message: "Select a valid WebP photo no larger than 150 KB." };
  }
  if (removePhoto && !version.success) return { message: "Save the product before removing a stored photo." };
  const bytes = photo ? await photo.arrayBuffer() : null;
  if (bytes && !isProductWebP(bytes)) return { message: "The photo must be a valid still WebP no larger than 800 pixels on either side." };

  const changingPhoto = Boolean(bytes || removePhoto);
  const store = changingPhoto ? getProductStorage() : null;
  if (changingPhoto && !store) return { message: storageUnavailable };

  let previous: StoredPhoto | null = null;
  if (changingPhoto && version.success) {
    const result = await client.from("products").select("image_path,image_url")
      .eq("id", id.data).eq("updated_at", version.data).maybeSingle<StoredPhoto>();
    if (result.error || !result.data) return { message: staleProduct };
    previous = result.data;
  }

  function write(media?: StoredPhoto) {
    const fields = { ...parsed.data, ...media };
    const table = client.from("products");
    const query = version.success
      ? table.update(fields).eq("id", id.data).eq("updated_at", version.data)
      : table.insert({ id: id.data, ...fields });
    return query.select("id").maybeSingle<{ id: string }>();
  }

  const outcome = bytes && store
    ? await writeProductPhoto(store, bytes, id.data, write)
    : { result: await write(removePhoto ? { image_path: null, image_url: null } : undefined) };
  if (!outcome.result) return { message: outcome.message };
  const { data, error } = outcome.result;
  if (error) {
    const failure = productSaveError(error);
    console.error("Product write rejected", {
      operation: version.success ? "update" : "insert",
      code: failure.code,
      cause: failure.cause,
    });

    if (error.code === "23505" && !version.success) {
      const existing = await client.from("products").select("id").eq("id", id.data).maybeSingle();
      if (existing.data && !existing.error) {
        revalidateProducts();
        return { message: "This draft was already saved. Check the product list, then clear the draft before adding a new product." };
      }
    }
    return { message: `${failure.message} (DB ${failure.code})` };
  }
  if (!data) return { message: staleProduct };

  const warning = store && previous ? await retireProductPhoto(client, store, previous) : undefined;
  revalidateProducts();
  return { success: true, message: version.success ? "Product updated." : "Product saved.", warning };
}

const productChange = z.discriminatedUnion("intent", [
  productVersion.extend({ intent: z.literal("stock"), in_stock: z.boolean() }),
  productVersion.extend({ intent: z.literal("delete") }),
]);

export async function changeProduct(input: unknown) {
  const { client } = await requireAdmin();
  const parsed = productChange.safeParse(input);
  if (!parsed.success) return { message: "Invalid product details." };
  const change = parsed.data;
  let previous: StoredPhoto | null = null;
  if (change.intent === "delete") {
    const result = await client.from("products").select("image_path,image_url")
      .eq("id", change.id).eq("updated_at", change.updated_at).maybeSingle<StoredPhoto>();
    if (result.error || !result.data) return { message: staleProduct };
    previous = result.data;
  }
  const hasPhoto = Boolean(previous?.image_path || previous?.image_url);
  const store = hasPhoto ? getProductStorage() : null;
  if (hasPhoto && !store) return { message: storageUnavailable };

  const table = client.from("products");
  const query = change.intent === "delete"
    ? table.delete()
    : table.update({ in_stock: change.in_stock });
  const { data, error } = await query.eq("id", change.id).eq("updated_at", change.updated_at).select("id").maybeSingle();
  if (error) return { message: "The change could not be saved. Check the product list before retrying." };
  if (!data) return { message: staleProduct };

  const warning = store && previous ? await retireProductPhoto(client, store, previous) : undefined;
  revalidateProducts();
  return { success: true, message: change.intent === "delete" ? "Product deleted." : "Stock status updated.", warning };
}

function revalidateProducts() {
  revalidatePath("/admin/products");
  revalidatePath("/admin");
  revalidatePath("/admin/brands");
  revalidatePath("/admin/categories");
  revalidatePath("/(storefront)", "layout");
}
