"use client";

import { useEffect, useId, useState } from "react";
import { findTaxonomyTargets } from "@/actions/taxonomy";
import { taxonomy, type TaxonomyKind, type TargetResults } from "@/lib/admin/taxonomy";
import { SEARCH_LIMIT } from "@/lib/storefront/query";

export function TaxonomyTargetPicker({ kind, sourceId, targetId, onTargetChange, invalid, errorId }: {
  kind: TaxonomyKind;
  sourceId: string;
  targetId: string;
  onTargetChange: (id: string) => void;
  invalid?: boolean;
  errorId: string;
}) {
  const id = useId();
  const singular = taxonomy[kind].singular;
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ query: string; attempt: number; data: TargetResults }>();
  const data = response?.query === query && response.attempt === attempt ? response.data : undefined;

  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(async () => {
      const data = await findTaxonomyTargets(kind, sourceId, query).catch(() => null);
      if (current) setResponse({ query, attempt, data });
    }, 250);
    return () => { current = false; window.clearTimeout(timer); };
  }, [attempt, kind, sourceId, query]);

  return (
    <div className="admin-target-picker">
      <div className="admin-field">
        <label htmlFor={`${id}-search`}>Search replacement {taxonomy[kind].title.toLowerCase()}</label>
        <input id={`${id}-search`} type="search" value={query} maxLength={SEARCH_LIMIT}
          onChange={event => { setQuery(event.target.value); onTargetChange(""); }}
          onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
      </div>
      <div className="admin-field">
        <label htmlFor={id}>Replacement {singular}</label>
        <select id={id} name="target" value={targetId} onChange={event => onTargetChange(event.target.value)}
          disabled={!data?.options.length} required aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-status ${errorId}` : `${id}-status`}>
          <option value="">Choose a {singular}</option>
          {data?.options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
        <p id={`${id}-status`} role="status">
          {data === undefined ? "Loading replacements…" : data === null ? "Replacements could not be loaded."
            : !data.options.length ? "No replacements found." : data.more ? "Search to narrow the choices." : ""}
        </p>
      </div>
      {data === null && <button className="admin-button" type="button" onClick={() => setAttempt(attempt + 1)}>Retry replacements</button>}
    </div>
  );
}
