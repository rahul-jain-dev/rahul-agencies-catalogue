"use client";

import { useActionState } from "react";
import { saveStoreSettings } from "@/actions/store-settings";
import { settingLimits, type SettingField, type SettingsFormState, type SettingsValues } from "@/lib/admin/store-settings";

type Field = {
  name: SettingField;
  label: string;
  wide?: boolean;
  rows?: number;
  type?: "tel" | "url";
  hint?: string;
};

const groups: { title: string; fields: Field[] }[] = [
  { title: "Store identity", fields: [
    { name: "store_name", label: "Store name", wide: true },
    { name: "about_description", label: "Business description", wide: true, rows: 4 },
  ] },
  { title: "Contact and location", fields: [
    { name: "phone", label: "Contact number", type: "tel" },
    { name: "maps_url", label: "Google Maps link", type: "url", hint: "Paste the HTTPS share link for your business location." },
    { name: "address", label: "Address", rows: 3 },
    { name: "opening_hours", label: "Business hours", rows: 3 },
  ] },
  { title: "Website metadata", fields: [
    { name: "website_title", label: "Website title", wide: true, hint: "Uses the store name when left blank." },
    { name: "website_description", label: "Website description", rows: 3, wide: true },
  ] },
];

function SettingsField({ field, value, error }: { field: Field; value: string; error?: string }) {
  const { name, label, rows, type, hint, wide } = field;
  const id = `settings-${name}`;
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ");
  const props = {
    id, name,
    defaultValue: value,
    maxLength: settingLimits[name],
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy || undefined,
  };
  return (
    <div className="admin-field" data-wide={wide}>
      <label htmlFor={id}>{label}{name === "store_name" && <span aria-hidden="true"> *</span>}</label>
      {rows
        ? <textarea {...props} rows={rows} />
        : <input {...props} type={type ?? "text"} required={name === "store_name"} />}
      {hint && <p id={`${id}-hint`}>{hint}</p>}
      {error && <p id={`${id}-error`} className="admin-field-error">{error}</p>}
    </div>
  );
}

export function StoreSettingsForm({ initialValues, version }: { initialValues: SettingsValues; version: string }) {
  const [state, submit, pending] = useActionState<SettingsFormState, FormData>(saveStoreSettings, {});
  const values = state.values ?? initialValues;

  return (
    <form className="admin-settings" action={submit} aria-busy={pending}>
      <input type="hidden" name="version" value={state.version ?? version} />
      {groups.map(group => <fieldset key={group.title} className="admin-panel" disabled={pending}>
        <legend>{group.title}</legend>
        <div className="admin-fields">
          {group.fields.map(field => <SettingsField key={field.name} field={field}
            value={values[field.name]} error={state.errors?.[field.name]?.[0]} />)}
        </div>
      </fieldset>)}
      <div className="admin-settings-footer">
        <button type="submit" disabled={pending} className="admin-button admin-button-primary">
          {pending ? "Saving…" : "Save settings"}
        </button>
        <p role="status" className="admin-message" data-success={state.saved}>{state.message}</p>
      </div>
    </form>
  );
}
