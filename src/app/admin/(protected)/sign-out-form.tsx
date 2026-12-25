"use client";

import { LogOut } from "lucide-react";
import { useActionState } from "react";
import { signOutAdmin } from "@/actions/admin-auth";

export function SignOutForm() {
  const [state, submit, pending] = useActionState(signOutAdmin, {});

  return (
    <form action={submit} aria-busy={pending} className="admin-sign-out">
      <button type="submit" disabled={pending} className="admin-button">
        <LogOut size={16} aria-hidden="true" />
        {pending ? "Signing out…" : "Sign out"}
      </button>
      <p role="status" className="admin-sign-out-status" hidden={!state.message}>{state.message}</p>
    </form>
  );
}
