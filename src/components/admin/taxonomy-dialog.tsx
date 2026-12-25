"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { mutateTaxonomy } from "@/actions/taxonomy";
import { TAXONOMY_NAME_LIMIT, taxonomy, type TaxonomyKind, type TaxonomyRow } from "@/lib/admin/taxonomy";
import { TaxonomyTargetPicker } from "./taxonomy-target-picker";

export type TaxonomyOperation = "rename" | "delete" | "reassign";

export function TaxonomyDialog({ kind, entry, operation, onClose, onSuccess }: {
  kind: TaxonomyKind;
  entry: TaxonomyRow;
  operation: TaxonomyOperation;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(entry.name);
  const [target, setTarget] = useState("");
  const [state, action, pending] = useActionState(async (previous: Awaited<ReturnType<typeof mutateTaxonomy>>, form: FormData) => {
    const result = await mutateTaxonomy(previous, form);
    if (result.success) {
      dialog.current?.close();
      onSuccess(result.message ?? "Change saved.");
    }
    return result;
  }, {});
  const { singular } = taxonomy[kind];
  const rename = operation === "rename";
  const reassign = operation === "reassign";
  const title = rename ? `Rename ${singular}` : reassign ? `Reassign and delete ${singular}` : `Delete ${singular}`;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    (rename ? nameField.current : cancel.current)?.focus();
    return () => element.close();
  }, [rename]);

  return (
    <dialog ref={dialog} className="admin-taxonomy-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
      onCancel={event => { event.preventDefault(); if (!pending) onClose(); }}>
      <div className="admin-taxonomy-dialog-body">
        <h2 id={`${id}-title`}>{title}</h2>
        <p id={`${id}-description`}>
          {rename ? <>Change the name of <strong>{entry.name}</strong>.</>
            : reassign ? <>Move all references from <strong>{entry.name}</strong> to the replacement {singular}. This also deletes <strong>{entry.name}</strong>.</>
              : <>Permanently delete <strong>{entry.name}</strong>?</>}
        </p>
        <form action={action} aria-busy={pending}>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="intent" value={operation} />
          <input type="hidden" name="id" value={entry.id} />
          <input type="hidden" name="originalName" value={entry.name} />
          <fieldset disabled={pending}>
            {rename && <div className="admin-field">
              <label htmlFor={`${id}-name`}>New name</label>
              <input ref={nameField} id={`${id}-name`} name="name" value={name} onChange={event => setName(event.target.value)}
                required maxLength={TAXONOMY_NAME_LIMIT} aria-invalid={state.field === "name" || undefined}
                aria-describedby={state.field === "name" ? `${id}-feedback` : undefined} />
            </div>}
            {reassign && <TaxonomyTargetPicker kind={kind} sourceId={entry.id} targetId={target} onTargetChange={setTarget}
              invalid={state.field === "target"} errorId={`${id}-feedback`} />}
          </fieldset>
          <p id={`${id}-feedback`} className="admin-message admin-taxonomy-feedback" role="status">{state.message}</p>
          <div className="admin-taxonomy-dialog-actions">
            <button ref={cancel} className="admin-button" type="button" onClick={onClose} disabled={pending}>Cancel</button>
            <button className={`admin-button ${rename ? "admin-button-primary" : "admin-button-danger"}`} type="submit"
              disabled={pending || (reassign && !target)}>
              {pending ? "Saving…" : rename ? "Save name" : reassign ? "Reassign and delete" : "Delete"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
