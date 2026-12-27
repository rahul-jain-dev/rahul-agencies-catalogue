type WriteError = { code: string; message?: string };

const schemaErrors = ["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"];

export function isDefiniteProductRejection(code: string) {
  // 40003 means statement completion is unknown, so the object may still be linked.
  return /^(22|23)[A-Z0-9]{3}$/.test(code)
    || ["40001", "40002", "40P01", "42501"].includes(code)
    || schemaErrors.includes(code);
}

export function productSaveError(error: WriteError) {
  const code = /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code) ? error.code : "UNKNOWN";
  const message = error.message ?? "";
  if (code === "42501") {
    if (/row.level security/i.test(message)) {
      return { code, cause: "row_security", message: "Supabase row security denied the save. Check that the signed-in admin is also configured in the database." };
    }
    return { code, cause: "database_permission", message: "Supabase denied a database permission required to save products. Check the product table and policy grants." };
  }
  if (code === "23503") {
    return { code, cause: "foreign_key", message: "The selected brand or category no longer exists. Choose another option." };
  }
  if (code === "23505") {
    return { code, cause: "unique_conflict", message: "A conflicting record prevented this save. Check the product list before trying again." };
  }
  if (code === "23514") {
    return { code, cause: "check_constraint", message: "The database rejected the product details or photo reference. Check the prices and media settings before retrying." };
  }
  if (schemaErrors.includes(code)) {
    return { code, cause: "schema", message: "The Supabase product schema or API schema cache does not match this app. Check the applied migrations." };
  }
  return { code, cause: "database_write", message: "Supabase did not confirm the product save. Check the product list before retrying." };
}
