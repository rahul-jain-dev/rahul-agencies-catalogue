"use server";

import { z } from "zod";
import { catalogueVersion, type CatalogueFeedback } from "@/lib/admin/catalogues";
import { catalogueStorageUnavailable, revalidateCatalogues, staleCatalogue } from "@/lib/admin/catalogue-save";
import { catalogueMediaColumns, getCatalogueStorage, retireCatalogueMedia, type CatalogueMedia } from "@/lib/admin/catalogue-storage";
import { requireAdmin } from "@/lib/auth/admin";

const catalogueChange = z.discriminatedUnion("intent", [
  catalogueVersion.extend({ intent: z.literal("visibility"), is_active: z.boolean() }),
  catalogueVersion.extend({ intent: z.literal("delete") }),
]);

export async function changeCatalogue(input: unknown): Promise<CatalogueFeedback> {
  const { client } = await requireAdmin();
  const parsed = catalogueChange.safeParse(input);
  if (!parsed.success) return { message: "Invalid catalogue details." };

  const change = parsed.data;
  const table = client.from("company_catalogues");
  let previous: CatalogueMedia | null = null;
  if (change.intent === "delete") {
    const result = await table.select(catalogueMediaColumns).eq("id", change.id).eq("updated_at", change.updated_at)
      .maybeSingle<CatalogueMedia>();
    if (result.error || !result.data) return { message: staleCatalogue };
    previous = result.data;
  }
  const hasMedia = Boolean(previous?.file_path || previous?.cover_path || previous?.cover_url);
  const store = hasMedia ? getCatalogueStorage() : null;
  if (hasMedia && !store) return { message: catalogueStorageUnavailable };

  const query = change.intent === "delete" ? table.delete() : table.update({ is_active: change.is_active });
  const { data, error } = await query.eq("id", change.id).eq("updated_at", change.updated_at).select("id").maybeSingle();
  if (error) return { message: "The change could not be confirmed. Check the list before retrying." };
  if (!data) return { message: staleCatalogue };

  const warning = previous && store
    ? await retireCatalogueMedia(client, store, previous, { document: true, cover: true })
    : undefined;
  revalidateCatalogues();
  return { success: true, message: change.intent === "delete" ? "Catalogue deleted."
    : change.is_active ? "Catalogue published." : "Catalogue hidden.", warning };
}
