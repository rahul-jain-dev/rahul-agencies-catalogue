"use server";

import { z } from "zod";
import { offerVersion, type OfferFeedback } from "@/lib/admin/offers";
import { offerStorageUnavailable, revalidateOffers, saveOfferWithMedia, staleOffer } from "@/lib/admin/offer-save";
import { getOfferStorage, offerMediaColumns, retireOfferPoster, type OfferMedia } from "@/lib/admin/offer-storage";
import { requireAdmin } from "@/lib/auth/admin";

const offerChange = z.discriminatedUnion("intent", [
  offerVersion.extend({ intent: z.literal("visibility"), is_active: z.boolean() }),
  offerVersion.extend({ intent: z.literal("delete") }),
]);

export async function saveOffer(_state: OfferFeedback | undefined, form: FormData): Promise<OfferFeedback> {
  const { client } = await requireAdmin();
  return saveOfferWithMedia(client, form);
}

export async function changeOffer(input: unknown): Promise<OfferFeedback> {
  const { client } = await requireAdmin();
  const parsed = offerChange.safeParse(input);
  if (!parsed.success) return { message: "Invalid offer details." };

  const change = parsed.data;
  const table = client.from("offers");
  let previous: OfferMedia | null = null;
  if (change.intent === "delete") {
    const existing = await table
      .select(offerMediaColumns)
      .eq("id", change.id)
      .eq("updated_at", change.updated_at)
      .maybeSingle<OfferMedia>();
    if (existing.error || !existing.data) return { message: staleOffer };
    previous = existing.data;
  }

  const hasMedia = Boolean(previous?.image_path || previous?.image_url);
  const store = hasMedia ? getOfferStorage() : null;
  if (hasMedia && !store) return { message: offerStorageUnavailable };

  const query = change.intent === "delete" ? table.delete() : table.update({ is_active: change.is_active });
  const { data, error } = await query.eq("id", change.id).eq("updated_at", change.updated_at).select("id").maybeSingle();
  if (error) return { message: "The change could not be confirmed. Check the list before retrying." };
  if (!data) return { message: staleOffer };

  const warning = previous && store ? await retireOfferPoster(client, store, previous) : undefined;
  revalidateOffers();
  return {
    success: true,
    message: change.intent === "delete" ? "Offer deleted." : change.is_active ? "Offer published." : "Offer hidden.",
    warning,
  };
}
