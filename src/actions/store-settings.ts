"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { settingFields, settingLimits, storeSettingsId, toSettingsValues, type SettingsFormState, type SettingsValues } from "@/lib/admin/store-settings";
import { requireAdmin } from "@/lib/auth/admin";
import { mapsLink } from "@/lib/storefront/format";

const field = (limit: number) => z.string().trim().max(limit, `Use at most ${limit} characters.`);
const nullable = (value: string) => value || null;

const settingsInput = z.object({
  store_name: field(settingLimits.store_name).min(1, "Enter the store name."),
  about_description: field(settingLimits.about_description).transform(nullable),
  phone: field(settingLimits.phone)
    .refine(value => !value || /^\+?[0-9]{5,15}$/.test(value.replace(/[\s().-]/g, "")), "Enter a contact number with 5 to 15 digits.")
    .transform(nullable),
  address: field(settingLimits.address).transform(nullable),
  maps_url: field(settingLimits.maps_url)
    .refine(value => !value || mapsLink(value) !== null, "Enter an HTTPS Google Maps link.")
    .transform(value => mapsLink(nullable(value))),
  opening_hours: field(settingLimits.opening_hours).transform(nullable),
  website_title: field(settingLimits.website_title).transform(nullable),
  website_description: field(settingLimits.website_description).transform(nullable),
});

export async function saveStoreSettings(_state: SettingsFormState, form: FormData): Promise<SettingsFormState> {
  const { client } = await requireAdmin();
  const input = Object.fromEntries(settingFields.map(name => [name, form.get(name)]));
  const values = Object.fromEntries(settingFields.map(name => {
    const value = input[name];
    return [name, typeof value === "string" ? value.slice(0, settingLimits[name]) : ""];
  })) as SettingsValues;
  const version = z.iso.datetime({ offset: true }).safeParse(form.get("version"));
  if (!version.success) return { values, message: "Reload Store Settings and try again." };

  const parsed = settingsInput.safeParse(input);
  if (!parsed.success) return {
    values, version: version.data, errors: z.flattenError(parsed.error).fieldErrors,
    message: "Check the highlighted fields.",
  };

  const { data, error } = await client.from("store_settings")
    .update(parsed.data)
    .eq("id", storeSettingsId)
    .eq("updated_at", version.data)
    .select("updated_at")
    .maybeSingle<{ updated_at: string }>();

  if (error) return { values, version: version.data, message: "Settings could not be saved. Try again." };
  if (!data) return { values, version: version.data, message: "The settings could not be updated. Reload to check for newer values and confirm your access." };

  revalidatePath("/(storefront)", "layout");
  revalidatePath("/admin", "layout");
  return { values: toSettingsValues(parsed.data), version: data.updated_at, saved: true, message: "Store settings saved." };
}
