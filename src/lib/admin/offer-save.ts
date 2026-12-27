import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { offerFields, offerVersion, type OfferFeedback } from "@/lib/admin/offers";
import {
  discardOfferObject, getOfferStorage, offerMediaColumns, prepareOfferPoster, putOfferPoster, retireOfferPoster,
  type OfferMedia,
} from "@/lib/admin/offer-storage";
import { isDefiniteProductRejection as isDefiniteWriteRejection } from "@/lib/admin/product-save-error";

export const staleOffer = "This offer has changed or is unavailable. Reload the list before retrying.";
export const offerStorageUnavailable = "Offer poster storage is unavailable. Check the R2 settings and try again.";

export function revalidateOffers() {
  revalidatePath("/admin/offers");
  revalidatePath("/admin");
  revalidatePath("/admin/brands");
  revalidatePath("/offers");
  revalidatePath("/");
}

export async function saveOfferWithMedia(client: SupabaseClient, form: FormData): Promise<OfferFeedback> {
  const parsed = offerFields.safeParse({
    title: String(form.get("title") ?? ""),
    subtitle: String(form.get("subtitle") ?? ""),
    badge_text: String(form.get("badge_text") ?? ""),
    brand_id: String(form.get("brand_id") ?? ""),
    starts_at: String(form.get("starts_at") ?? ""),
    ends_at: String(form.get("ends_at") ?? ""),
    is_active: form.get("is_active") === "on",
    show_on_banner: form.get("show_on_banner") === "on",
  });
  if (!parsed.success) return { message: parsed.error.issues[0].message };

  const id = z.uuid().safeParse(form.get("id"));
  const versionField = form.get("updated_at");
  const version = offerVersion.shape.updated_at.safeParse(versionField);
  if (!id.success || (versionField !== null && versionField !== "" && !version.success)) {
    return { message: "Invalid offer details." };
  }

  const posterFile = form.get("poster_file");
  const removePoster = form.get("remove_poster") === "yes";
  if (posterFile !== null && removePoster) {
    return { message: "Choose a replacement poster or remove the poster." };
  }

  const table = client.from("offers");
  let previous: OfferMedia | null = null;
  if (version.success) {
    const result = await table.select(offerMediaColumns).eq("id", id.data).eq("updated_at", version.data)
      .maybeSingle<OfferMedia>();
    if (result.error || !result.data) return { message: staleOffer };
    previous = result.data;
  }

  const posterInput = await prepareOfferPoster(posterFile);
  if (posterInput.message) return { message: posterInput.message };

  const retirePoster = Boolean(previous?.image_path && (removePoster || posterInput.upload));
  const needsStorage = Boolean(posterInput.upload || retirePoster);
  const store = needsStorage ? getOfferStorage() : null;
  if (needsStorage && !store) return { message: offerStorageUnavailable };

  const attempted: string[] = [];
  const media: Partial<OfferMedia> = {};
  if (removePoster) Object.assign(media, { image_url: null, image_path: null });
  try {
    if (store && posterInput.upload) {
      Object.assign(media, await putOfferPoster(store, posterInput.upload, attempted));
    }
  } catch {
    const cleaned = store && attempted.length ? await discardOfferObject(store, attempted[0]) : true;
    return {
      message: "The poster upload failed. Check the file and try saving again.",
      warning: cleaned ? undefined : "An uploaded poster still needs storage cleanup.",
    };
  }

  const fields = { ...parsed.data, ...media };
  const query = version.success
    ? table.update(fields).eq("id", id.data).eq("updated_at", version.data)
    : table.insert({ ...fields, id: id.data });
  const result = await Promise.resolve(query.select("id").maybeSingle()).catch(() => null);

  if (result?.data && !result.error) {
    const warning = previous && retirePoster
      ? await retireOfferPoster(client, store, previous)
      : undefined;
    revalidateOffers();
    return { success: true, message: version.success ? "Offer updated." : "Offer added.", warning };
  }

  let warning: string | undefined;
  if (store && attempted.length) {
    if (result && (!result.error || isDefiniteWriteRejection(result.error.code))) {
      if (!await discardOfferObject(store, attempted[0])) warning = "Uploaded poster still needs storage cleanup.";
    } else {
      console.error("Offer save needs media reconciliation", { id: id.data, keys: attempted });
      warning = "The uploaded poster was kept while the save is verified.";
    }
  }

  const error = result?.error?.code;
  if (error === "42501") return { message: "Supabase denied the save. Check the database administrator assignment.", warning };
  if (error === "23503") return { message: "This brand is no longer available. Select another brand.", warning };
  if (error === "23514") return { message: "Check the offer title and date range before saving.", warning };
  if (error === "23505" && !version.success) {
    revalidateOffers();
    return { message: "This draft may already be saved. Check the list before starting a new draft.", warning };
  }
  if (!result || error) return { message: "The save could not be confirmed. Check the list before retrying.", warning };
  return { message: staleOffer, warning };
}
