"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { FilterOption } from "@/lib/storefront/data";
import { SEARCH_LIMIT } from "@/lib/storefront/query";

export function BrowseSearch({ id, label, value, onChange, onClear }: {
  id: string; label: string; value: string; onChange: (value: string) => void; onClear: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="store-search-field">
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search size={19} aria-hidden="true" />
      <input ref={input} id={id} type="search" value={value} maxLength={SEARCH_LIMIT}
        onChange={event => onChange(event.target.value)} placeholder={label} />
      {value && <button type="button" className="store-icon-button" aria-label="Clear search" onClick={() => {
        onClear();
        input.current?.focus();
      }}><X size={18} aria-hidden="true" /></button>}
    </div>
  );
}

export function FilterPicker({ label, options, value, onChange }: {
  label: string; options: FilterOption[]; value: string; onChange: (value: string) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [active, setActive] = useState(0);
  const plural = label === "Category" ? "categories" : "brands";
  const all = { id: "", name: `All ${plural}` };
  const matches = [all, ...options].filter(item => item.name.toLowerCase().includes(term.trim().toLowerCase()));
  const selected = options.find(item => item.id === value);

  useEffect(() => { if (open) field.current?.focus(); }, [open]);
  useEffect(() => {
    list.current?.children.item(active)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function show() {
    setTerm("");
    setActive(selected ? options.indexOf(selected) + 1 : 0);
    setOpen(true);
  }

  function pick(id: string) {
    onChange(id);
    setOpen(false);
    trigger.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive(index => Math.max(0, Math.min(matches.length - 1, index + step)));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (matches[active]) pick(matches[active].id);
    }
  }

  return (
    <div className="store-picker" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <span className="store-picker-label" aria-hidden="true">{label}</span>
      <button ref={trigger} type="button" className="store-button store-picker-trigger" aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined} aria-haspopup="listbox"
        aria-label={`${label}: ${selected?.name ?? (value ? "Selected" : all.name)}`}
        onClick={() => { if (open) setOpen(false); else show(); }}
        onKeyDown={event => { if (event.key === "ArrowDown" && !open) { event.preventDefault(); show(); } }}>
        <span>{selected?.name ?? (value ? `${label} selected` : all.name)}</span><ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && <div className="store-picker-popup">
        <input ref={field} role="combobox" aria-label={`Search ${plural}`} type="search"
          value={term} onChange={event => { setTerm(event.target.value); setActive(0); }}
          placeholder={`Search ${plural}`} aria-expanded="true" aria-autocomplete="list"
          aria-controls={`${id}-list`} aria-activedescendant={matches[active] ? `${id}-${active}` : undefined}
          onKeyDown={onKeyDown} />
        <ul ref={list} role="listbox" id={`${id}-list`} aria-label={`${label} options`}>
          {matches.map((item, index) => (
            <li key={item.id} id={`${id}-${index}`} role="option" aria-selected={item.id === value}
              data-active={active === index} onMouseDown={event => event.preventDefault()} onClick={() => pick(item.id)}>
              <span>{item.name}</span>{item.id === value && <Check size={15} aria-hidden="true" />}
            </li>
          ))}
        </ul>
        {!matches.length && <p role="status">No matching {plural}.</p>}
      </div>}
    </div>
  );
}

export function FilterPills({ label, all, options, value, onChange }: {
  label: string; all: string; options: FilterOption[]; value: string; onChange: (value: string) => void;
}) {
  if (!options.length) return null;
  return (
    <div className="store-pills" role="group" aria-label={label}>
      {[{ id: "", name: all }, ...options].map(item => (
        <button type="button" key={item.id} aria-pressed={value === item.id} onClick={() => onChange(item.id)}>{item.name}</button>
      ))}
    </div>
  );
}
