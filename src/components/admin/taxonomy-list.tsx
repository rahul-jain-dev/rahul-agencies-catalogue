"use client";

import { ArrowRightLeft, Pencil, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { taxonomy, type TaxonomyKind, type TaxonomyRow } from "@/lib/admin/taxonomy";
import { TaxonomyDialog, type TaxonomyOperation } from "./taxonomy-dialog";

const format = new Intl.NumberFormat("en-IN");

export function TaxonomyList({ kind, entries, total, search }: {
  kind: TaxonomyKind;
  entries: TaxonomyRow[];
  total: number | null;
  search: string;
}) {
  const [dialog, setDialog] = useState<{ entry: TaxonomyRow; operation: TaxonomyOperation }>();
  const [message, setMessage] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const title = taxonomy[kind].title.toLowerCase();

  return (
    <section className="admin-taxonomy-list admin-panel" aria-labelledby="taxonomy-results">
      <div className="admin-taxonomy-list-heading">
        <h2 id="taxonomy-results" ref={heading} tabIndex={-1}>{search ? "Search results" : `All ${title}`}</h2>
        {total !== null && <span>{format.format(total)} {total === 1 ? taxonomy[kind].singular : title}</span>}
      </div>
      <p className="admin-message admin-taxonomy-feedback" data-success="true" role="status">{message}</p>
      {entries.length ? (
        <ul className="admin-taxonomy-rows">
          {entries.map(entry => {
            const inUse = entry.product_count > 0 || (entry.catalogue_count ?? 0) > 0 || (entry.offer_count ?? 0) > 0;
            return (
              <li key={entry.id} className="admin-taxonomy-row">
                <h3>{entry.name}</h3>
                <dl className="admin-taxonomy-usage">
                  <div><dt>Products</dt><dd>{format.format(entry.product_count)}</dd></div>
                  {entry.catalogue_count !== undefined && <div><dt>Catalogues</dt><dd>{format.format(entry.catalogue_count)}</dd></div>}
                  {entry.offer_count !== undefined && <div><dt>Offers</dt><dd>{format.format(entry.offer_count)}</dd></div>}
                </dl>
                <div className="admin-taxonomy-actions">
                  <button type="button" className="admin-button" aria-label={`Rename ${entry.name}`}
                    onClick={() => { setMessage(""); setDialog({ entry, operation: "rename" }); }}>
                    <Pencil size={15} aria-hidden="true" /> Rename
                  </button>
                  <button type="button" className="admin-button" aria-label={`${inUse ? "Reassign" : "Delete"} ${entry.name}`}
                    onClick={() => { setMessage(""); setDialog({ entry, operation: inUse ? "reassign" : "delete" }); }}>
                    {inUse ? <ArrowRightLeft size={15} aria-hidden="true" /> : <Trash2 size={15} aria-hidden="true" />}
                    {inUse ? "Reassign" : "Delete"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="admin-taxonomy-empty">{total === null || total > 0 ? "No entries on this page."
        : search ? `No ${title} match your search.` : `No ${title} yet.`}</p>}
      {dialog && <TaxonomyDialog
        kind={kind} entry={dialog.entry} operation={dialog.operation}
        onClose={() => setDialog(undefined)}
        onSuccess={message => { setDialog(undefined); setMessage(message); heading.current?.focus(); }}
      />}
    </section>
  );
}
