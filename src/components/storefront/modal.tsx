"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const startedOutside = useRef(false);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const active = document.documentElement;
    const previousOverflow = active.style.overflow;
    active.style.overflow = "hidden";
    return () => {
      element?.close();
      active.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog className="store-dialog" ref={dialog} aria-labelledby={titleId}
      onClose={event => { if (!event.currentTarget.open) onClose(); }}
      onPointerDown={event => { startedOutside.current = event.target === event.currentTarget; }}
      onClick={event => { if (startedOutside.current && event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="store-dialog-inner">
        <div className="store-dialog-heading">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="store-button store-icon-button" aria-label="Close dialog" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
