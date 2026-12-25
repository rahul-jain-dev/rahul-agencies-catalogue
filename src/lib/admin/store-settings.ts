export const settingLimits = {
  store_name: 120,
  about_description: 4000,
  phone: 40,
  address: 1000,
  maps_url: 2048,
  opening_hours: 1000,
  website_title: 160,
  website_description: 1000,
} as const;

export type SettingField = keyof typeof settingLimits;
export type SettingsValues = Record<SettingField, string>;
export const settingFields = Object.keys(settingLimits) as SettingField[];

export type SettingsFormState = {
  values?: SettingsValues;
  version?: string;
  errors?: Partial<Record<SettingField, string[]>>;
  message?: string;
  saved?: boolean;
};

export const storeSettingsId = "00000000-0000-0000-0000-000000000001";

export function toSettingsValues(row: Record<SettingField, string | null>): SettingsValues {
  return Object.fromEntries(settingFields.map(field => [field, row[field] ?? ""])) as SettingsValues;
}
