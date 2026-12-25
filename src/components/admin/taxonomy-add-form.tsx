"use client";

import { Plus } from "lucide-react";
import { useActionState, useId } from "react";
import { mutateTaxonomy } from "@/actions/taxonomy";
import { TAXONOMY_NAME_LIMIT, taxonomy, type TaxonomyKind } from "@/lib/admin/taxonomy";

export function TaxonomyAddForm({ kind }: { kind: TaxonomyKind }) {
  const [state, action, pending] = useActionState(mutateTaxonomy, {});
  const id = useId();
  const { singular } = taxonomy[kind];

  return (
    <form className="admin-taxonomy-add admin-panel" action={action} aria-busy={pending}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="intent" value="add" />
      <div className="admin-taxonomy-form-row">
        <div className="admin-field">
          <label htmlFor={id}>New {singular} name</label>
          <input id={id} name="name" defaultValue={state.name ?? ""} required maxLength={TAXONOMY_NAME_LIMIT}
            disabled={pending} aria-invalid={state.field === "name" || undefined}
            aria-describedby={state.field === "name" ? `${id}-feedback` : undefined} />
        </div>
        <button className="admin-button admin-button-primary" type="submit" disabled={pending}>
          <Plus size={16} aria-hidden="true" />{pending ? "Adding…" : `Add ${singular}`}
        </button>
      </div>
      <p id={`${id}-feedback`} role="status" className="admin-message admin-taxonomy-feedback" data-success={state.success}>
        {state.message}
      </p>
    </form>
  );
}
