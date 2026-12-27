import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { catalogueFields, catalogueVersion, type CatalogueFeedback } from "@/lib/admin/catalogues";
import {
  catalogueMediaColumns, discardCatalogueObjects, getCatalogueStorage, isManagedCatalogueUrl, prepareCatalogueUpload,
  putCatalogueObject, retireCatalogueMedia, type CatalogueMedia,
} from "@/lib/admin/catalogue-storage";
import { isDefiniteProductRejection as isDefiniteWriteRejection } from "@/lib/admin/product-save-error";

export const staleCatalogue = "This catalogue has changed or is unavailable. Reload the list before retrying.";
export const catalogueStorageUnavailable = "Catalogue storage is unavailable. Check the R2 settings and try again.";

export async function saveCatalogue(client: SupabaseClient, form: FormData): Promise<CatalogueFeedback> {
  const parsed = catalogueFields.safeParse({
    brand_id: form.get("brand_id"),
    title: form.get("title"),
    description: form.get("description"),
    is_active: form.get("is_active") === "on",
    file_type: form.get("file_type"),
    file_url: form.get("file_url"),
  });
  if (!parsed.success) return { message: parsed.error.issues[0].message };

  const id = z.uuid().safeParse(form.get("id"));
  const versionField = form.get("updated_at");
  const version = catalogueVersion.shape.updated_at.safeParse(versionField);
  if (!id.success || (versionField !== null && !version.success)) return { message: "Invalid catalogue details." };

  const { file_url, file_type, ...metadata } = parsed.data;
  const document = form.get("media_file");
  const cover = form.get("cover_file");
  const removeCover = form.get("remove_cover") === "yes";
  if (file_type === "link" && (!file_url || document !== null)) return { message: "Provide an external HTTPS catalogue URL." };
  if (file_type !== "link" && file_url !== null) return { message: "Choose one catalogue source." };
  if (cover !== null && removeCover) return { message: "Choose a replacement cover or remove the cover." };

  const table = client.from("company_catalogues");
  let previous: CatalogueMedia | null = null;
  if (version.success) {
    const result = await table.select(catalogueMediaColumns).eq("id", id.data).eq("updated_at", version.data)
      .maybeSingle<CatalogueMedia>();
    if (result.error || !result.data) return { message: staleCatalogue };
    previous = result.data;
  }
  if (file_type !== "link" && document === null && (previous?.file_type !== file_type || !previous.file_path)) {
    return { message: file_type === "pdf" ? "Choose a PDF to upload." : "Choose a catalogue image to upload." };
  }

  const documentInput = file_type === "link" ? {} : await prepareCatalogueUpload(document, file_type);
  if (documentInput.message) return { message: documentInput.message };
  const coverInput = await prepareCatalogueUpload(cover, "cover");
  if (coverInput.message) return { message: coverInput.message };

  const retireDocument = Boolean(previous && previous.file_type !== "link" && (file_type === "link" || documentInput.upload));
  const retireCover = Boolean(previous?.cover_path && (removeCover || coverInput.upload));
  const needsStorage = Boolean(documentInput.upload || coverInput.upload || retireDocument || retireCover);
  const changingLink = file_url !== null && (previous?.file_type !== "link" || previous.file_url !== file_url);
  const store = needsStorage || changingLink ? getCatalogueStorage() : null;
  if (needsStorage && !store) return { message: catalogueStorageUnavailable };
  if (changingLink && isManagedCatalogueUrl(store, file_url)) {
    return { message: "Use an external URL outside the app’s managed catalogue and cover storage." };
  }

  const attempted: string[] = [];
  const media: Partial<CatalogueMedia> = {};
  if (file_type === "link" && file_url) Object.assign(media, { file_type, file_url, file_path: null });
  if (removeCover) Object.assign(media, { cover_path: null, cover_url: null });
  try {
    if (store && documentInput.upload) {
      const source = await putCatalogueObject(store, documentInput.upload, attempted);
      Object.assign(media, { file_type, file_url: source.url, file_path: source.key });
    }
    if (store && coverInput.upload) {
      const thumbnail = await putCatalogueObject(store, coverInput.upload, attempted);
      Object.assign(media, { cover_url: thumbnail.url, cover_path: thumbnail.key });
    }
  } catch {
    const cleaned = store && await discardCatalogueObjects(store, attempted);
    return {
      message: "The upload failed. Check the file and try saving again.",
      warning: cleaned ? undefined : "An uploaded file still needs storage cleanup.",
    };
  }

  const fields = { ...metadata, ...media };
  const query = version.success
    ? table.update(fields).eq("id", id.data).eq("updated_at", version.data)
    : table.insert({ ...fields, id: id.data });
  const result = await Promise.resolve(query.select("id").maybeSingle()).catch(() => null);

  if (result?.data && !result.error) {
    const warning = previous && (retireDocument || retireCover)
      ? await retireCatalogueMedia(client, store, previous, { document: retireDocument, cover: retireCover })
      : undefined;
    revalidateCatalogues();
    return { success: true, message: version.success ? "Catalogue updated." : "Catalogue added.", warning };
  }

  let warning: string | undefined;
  if (store && attempted.length) {
    if (result && (!result.error || isDefiniteWriteRejection(result.error.code))) {
      if (!await discardCatalogueObjects(store, attempted)) warning = "Uploaded files still need storage cleanup.";
    } else {
      // A lost database response may follow a successful commit.
      console.error("Catalogue save needs media reconciliation", { id: id.data, keys: attempted });
      warning = "The uploaded files were kept while the save is verified.";
    }
  }
  const error = result?.error?.code;
  if (error === "42501") return { message: "Supabase denied the save. Check the database administrator assignment.", warning };
  if (error === "23503") return { message: "This brand is no longer available. Select another brand.", warning };
  if (error === "23505" && !version.success) {
    revalidateCatalogues();
    return { message: "This draft may already be saved. Check the list before starting a new draft.", warning };
  }
  if (!result || error) return { message: "The save could not be confirmed. Check the list before retrying.", warning };
  return { message: staleCatalogue, warning };
}

export function revalidateCatalogues() {
  revalidatePath("/admin/catalogues");
  revalidatePath("/admin");
  revalidatePath("/admin/brands");
  revalidatePath("/catalogues");
}
