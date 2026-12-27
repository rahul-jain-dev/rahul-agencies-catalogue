"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getTaxonomyTargets } from "@/lib/admin/taxonomy-data";
import { TAXONOMY_NAME_LIMIT, taxonomy, type TaxonomyMutationState, type TargetResults } from "@/lib/admin/taxonomy";
import { requireAdmin } from "@/lib/auth/admin";
import { SEARCH_LIMIT, searchTerm } from "@/lib/storefront/query";

const kindSchema = z.enum(["brands", "categories"]);
const idSchema = z.uuid().transform(id => id.toLowerCase());
const nameSchema = z.string().trim()
  .min(1, "Enter a name.")
  .max(TAXONOMY_NAME_LIMIT, `Use at most ${TAXONOMY_NAME_LIMIT} characters.`)
  .refine(name => !/[\p{Cc}\p{Cs}]/u.test(name), "Enter a single line of text without control characters.");
const currentEntry = { id: idSchema, originalName: z.string().min(1) };
const changeSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("add"), name: nameSchema }),
  z.object({ intent: z.literal("rename"), ...currentEntry, name: nameSchema }),
  z.object({ intent: z.literal("delete"), ...currentEntry }),
  z.object({ intent: z.literal("reassign"), id: idSchema, target: idSchema })
    .refine(({ id, target }) => id !== target, { path: ["target"] }),
]);

export async function findTaxonomyTargets(kind: unknown, sourceId: unknown, term: unknown): Promise<TargetResults> {
  const { client } = await requireAdmin();
  const limit = sourceId === null ? TAXONOMY_NAME_LIMIT : SEARCH_LIMIT;
  const input = z.object({ kind: kindSchema, sourceId: idSchema.nullable(), term: z.string().max(limit) }).safeParse({ kind, sourceId, term });
  if (!input.success) return null;
  return getTaxonomyTargets(client, input.data.kind, input.data.sourceId, searchTerm(input.data.term, limit));
}

export async function mutateTaxonomy(_state: TaxonomyMutationState, form: FormData): Promise<TaxonomyMutationState> {
  const { client } = await requireAdmin();
  const kind = kindSchema.safeParse(form.get("kind"));
  if (!kind.success) return { message: "This change could not be read. Refresh the page and try again." };
  const config = taxonomy[kind.data];
  const rawName = form.get("name");
  const draft = typeof rawName === "string" ? rawName.slice(0, TAXONOMY_NAME_LIMIT) : "";
  const input = changeSchema.safeParse({
    intent: form.get("intent"), id: form.get("id"), originalName: form.get("originalName"),
    name: rawName, target: form.get("target"),
  });
  if (!input.success) {
    const nameIssue = input.error.issues.find(issue => issue.path[0] === "name");
    if (nameIssue) return { field: "name", message: nameIssue.message, name: draft };
    if (input.error.issues.some(issue => issue.path[0] === "target")) {
      return { field: "target", message: `Choose a different ${config.singular} to receive the references.` };
    }
    return { message: "This change could not be read. Refresh the page and try again.", name: draft };
  }

  const change = input.data;
  const { intent } = change;
  let error: { code: string } | null;
  let option: TaxonomyMutationState["option"];
  if (change.intent === "reassign") {
    ({ error } = await client.rpc(config.reassign, { source_id: change.id, target_id: change.target }));
  } else {
    const table = client.from(kind.data);
    const query = change.intent === "add" ? table.insert({ name: change.name })
      : change.intent === "rename" ? table.update({ name: change.name }).eq("id", change.id).eq("name", change.originalName)
        : table.delete().eq("id", change.id).eq("name", change.originalName);
    const response = await query.select("id,name").maybeSingle<{ id: string; name: string }>();
    error = response.error;
    if (!error && response.data && intent === "add") option = response.data;
    if (!error && !response.data) {
      return { message: `This ${config.singular} may have changed or your access may have expired. Reload the list and try again.`, name: draft };
    }
  }

  if (error) {
    if ((intent === "add" || intent === "rename") && error.code === "23505") {
      return { field: "name", message: `A ${config.singular} with that name already exists.`, name: draft };
    }
    if (intent === "delete" && (error.code === "23503" || error.code === "23001")) {
      revalidatePath(config.href);
      return { message: `This ${config.singular} is now in use. Close this dialog and choose Reassign.` };
    }
    if (intent === "reassign" && error.code === "22023") {
      return { field: "target", message: "The source or replacement changed. Reload the list and choose again." };
    }
    if (error.code === "40001" || error.code === "40P01") {
      return { message: "Another change interrupted this request. Check the current list before retrying.", name: draft };
    }
    return { message: `The ${config.singular} could not be updated. Check the current list before trying again.`, name: draft };
  }

  revalidatePath(config.href);
  revalidatePath("/admin");
  revalidatePath("/(storefront)", "layout");
  const label = config.singular[0].toUpperCase() + config.singular.slice(1);
  const outcome = { add: "added", rename: "renamed", delete: "deleted", reassign: "reassigned and deleted" }[intent];
  return { success: true, message: `${label} ${outcome}.`, option };
}
