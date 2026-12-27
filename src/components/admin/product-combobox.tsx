"use client";

import { useEffect, useId, useRef, useState } from "react";
import { findTaxonomyTargets, mutateTaxonomy } from "@/actions/taxonomy";
import { TAXONOMY_NAME_LIMIT, taxonomy, type TargetResults, type TaxonomyKind, type TaxonomyOption } from "@/lib/admin/taxonomy";
import { searchTerm } from "@/lib/storefront/query";

export function ProductCombobox({ kind, value, recent, onChange, onCreating, fieldName, disabled = false, allowClear = false }: {
  kind: TaxonomyKind;
  value: TaxonomyOption | null;
  recent: TaxonomyOption[];
  onChange: (option: TaxonomyOption | null) => void;
  onCreating?: (busy: boolean) => void;
  fieldName: string;
  disabled?: boolean;
  allowClear?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [response, setResponse] = useState<{ query: string; data: TargetResults }>();
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const creating = useRef(false);
  const { singular } = taxonomy[kind];
  const term = searchTerm(query, TAXONOMY_NAME_LIMIT);
  const data = response?.query === term ? response.data : undefined;
  const options = term ? data?.options ?? [] : [...recent, ...(data?.options ?? []).filter(option =>
    !recent.some(item => item.id === option.id))];
  const canCreate = Boolean(onCreating && term && data && !data.options.some(option => option.name.toLowerCase() === term.toLowerCase()));

  useEffect(() => {
    if (!open) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      const data = await findTaxonomyTargets(kind, null, term).catch(() => null);
      if (current) setResponse({ query: term, data });
    }, 230);
    return () => { current = false; window.clearTimeout(timer); };
  }, [kind, open, term, attempt]);

  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, id]);

  function pick(option: TaxonomyOption) {
    onChange(option);
    input.current?.focus();
    setQuery("");
    setOpen(false);
    setActive(-1);
    setMessage("");
  }

  async function create() {
    if (!onCreating || disabled || creating.current) return;
    creating.current = true;
    onCreating(true);
    setMessage("");
    const form = new FormData();
    form.set("kind", kind);
    form.set("intent", "add");
    form.set("name", term);
    try {
      const result = await mutateTaxonomy({}, form);
      if (result.option) {
        pick(result.option);
        setResponse(undefined);
        setMessage(result.message ?? "");
      } else {
        setMessage(result.message ?? "Could not create this option.");
        setResponse(undefined);
        setAttempt(value => value + 1);
      }
    } catch {
      setMessage("Could not create this option. Search again before retrying.");
    } finally {
      creating.current = false;
      onCreating(false);
    }
  }

  return (
    <div className="admin-field admin-product-picker" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        setOpen(false);
        setActive(-1);
      }
    }}>
      <label htmlFor={id}>{kind === "brands" ? "Brand" : "Category"}</label>
      <input type="hidden" name={fieldName} value={value?.id ?? ""} />
      <input ref={input} id={id} role="combobox" type="text" autoComplete="off" aria-autocomplete="list"
        aria-expanded={open} aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open && options[active] ? `${id}-option-${active}` : undefined}
        placeholder={`Search ${singular} names`} value={open ? query : value?.name ?? query}
        maxLength={TAXONOMY_NAME_LIMIT} readOnly={disabled}
        onFocus={() => { if (!disabled) setOpen(true); }}
        onClick={() => { if (!disabled) setOpen(true); }}
        onChange={event => {
          setQuery(event.target.value);
          onChange(null);
          setOpen(true);
          setActive(-1);
          setMessage("");
        }}
        onKeyDown={event => {
          if (disabled) return;
          if (event.key === "Escape" && open) {
            event.preventDefault();
            setOpen(false);
            setActive(-1);
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setActive(index => !open || !options.length ? -1 : index < 0
              ? (event.key === "ArrowDown" ? 0 : options.length - 1)
              : Math.min(options.length - 1, Math.max(0, index + (event.key === "ArrowDown" ? 1 : -1))));
          } else if (event.key === "Enter" && open) {
            event.preventDefault();
            const option = options[active] ?? (term && options.length === 1 ? options[0] : undefined);
            if (option) pick(option);
          }
        }} />
      {open && <div className="admin-product-options">
        <ul id={`${id}-list`} role="listbox" aria-label={`Matching ${kind}`}>
          {options.map((option, index) => <li key={option.id} id={`${id}-option-${index}`}
            role="option" aria-selected={option.id === value?.id} data-active={index === active}
            onMouseDown={event => event.preventDefault()} onClick={() => { if (!disabled) pick(option); }}>
            {option.name}{!term && index < recent.length && <small>Recent</small>}
          </li>)}
        </ul>
        <p role="status">{data === undefined ? "Loading options…" : data === null ? "Options could not be loaded."
          : !options.length ? "No matching options." : data.more ? "Type to narrow the results." : ""}</p>
        {data === null && <button type="button" className="admin-button" disabled={disabled} onClick={() => {
          setResponse(undefined);
          setAttempt(value => value + 1);
        }}>Retry search</button>}
        {canCreate && <button type="button" className="admin-button" disabled={disabled}
          onMouseDown={event => event.preventDefault()} onClick={create}>Create “{term}”</button>}
        {(!onCreating || allowClear) && value && <button type="button" className="admin-button" onClick={() => {
          onChange(null);
          setQuery("");
          input.current?.focus();
          setOpen(false);
        }}>Clear {singular}</button>}
      </div>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
