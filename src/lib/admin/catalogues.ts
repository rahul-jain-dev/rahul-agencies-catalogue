import { z } from "zod";
import { safeHttps } from "@/lib/storefront/format";

export const catalogueLimits = { title: 200, description: 4000, url: 2048 };
const controlCharacters = /[\p{Cc}\p{Cs}]/u;

function externalCatalogueUrl(value: string) {
  if (!/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(value)) return null;
  const href = safeHttps(value);
  // Match the existing database constraint on the canonical authority.
  return href && href.length <= catalogueLimits.url
    && /^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]{1,5})?\//i.test(href) ? href : null;
}

export const catalogueVersion = z.object({ id: z.uuid(), updated_at: z.iso.datetime({ offset: true }) });
export const catalogueSourceType = z.enum(["link", "pdf", "image"]);
export type CatalogueSource = z.infer<typeof catalogueSourceType>;

export const catalogueFields = z.object({
  brand_id: z.uuid({ error: "Select a brand." }),
  title: z.string().trim().min(1, "Enter a catalogue title.").max(catalogueLimits.title)
    .refine(value => !controlCharacters.test(value), "Enter a title on one line."),
  description: z.string().trim().max(catalogueLimits.description)
    .refine(value => !controlCharacters.test(value.replace(/[\t\n\r]/g, "")), "Enter a plain-text description.")
    .transform(value => value || null),
  is_active: z.boolean(),
  file_type: catalogueSourceType,
  file_url: z.string().max(catalogueLimits.url)
    .refine(value => !controlCharacters.test(value), "Enter a valid HTTPS catalogue URL.")
    .transform(value => externalCatalogueUrl(value.trim()))
    .pipe(z.string({ error: "Enter a valid HTTPS catalogue URL without credentials." }))
    .nullable(),
});

export const adminCatalogue = catalogueVersion.extend({
  brand: z.object({ id: z.uuid(), name: z.string() }),
  title: z.string(),
  description: z.string().nullable(),
  is_active: z.boolean(),
  file_type: catalogueSourceType,
  file_url: z.string(),
  cover_url: z.string().nullable(),
});

export type AdminCatalogue = z.infer<typeof adminCatalogue>;
export type CatalogueFeedback = { message: string; success?: boolean; warning?: string };
