import { Settings } from "lucide-react";
import { AdminHeading } from "@/components/admin/admin-heading";
import { settingFields, storeSettingsId, toSettingsValues, type SettingField } from "@/lib/admin/store-settings";
import { requireAdmin } from "@/lib/auth/admin";
import { StoreSettingsForm } from "./store-settings-form";

type StoreSettingsRow = Record<SettingField, string | null> & { updated_at: string };

export default async function StoreSettingsPage() {
  const { client } = await requireAdmin();
  const { data, error } = await client.from("store_settings")
    .select(`${settingFields.join(",")},updated_at`)
    .eq("id", storeSettingsId)
    .maybeSingle<StoreSettingsRow>();

  return (
    <>
      <AdminHeading title="Store Settings" description="Edit the business information shown on the public website." icon={Settings} />
      {data && !error
        ? <StoreSettingsForm initialValues={toSettingsValues(data)} version={data.updated_at} />
        : <p className="admin-message" role="status">Store settings could not be loaded. Reload this page to try again.</p>}
    </>
  );
}
