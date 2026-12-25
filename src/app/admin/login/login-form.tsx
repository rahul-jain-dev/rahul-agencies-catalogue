"use client";

import { useActionState } from "react";
import { signInAdmin } from "@/actions/admin-auth";

const inputClass = "h-11 w-full rounded-(--control-radius) border border-(--control-line) bg-(--surface) px-3 text-base aria-invalid:border-(--out)";

export function LoginForm() {
  const [state, submit, pending] = useActionState(signInAdmin, {});

  return (
    <form action={submit} aria-busy={pending} className="mt-5 space-y-4">
      <div className="space-y-1">
        <label htmlFor="admin-email" className="text-sm font-medium">Email</label>
        <input id="admin-email" name="email" type="email" required maxLength={254}
          autoComplete="username" autoCapitalize="none" spellCheck={false}
          aria-invalid={state.field === "email"}
          aria-describedby={state.field === "email" ? "login-feedback" : undefined}
          className={inputClass}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="admin-password" className="text-sm font-medium">Password</label>
        <input id="admin-password" name="password" type="password" required maxLength={1024}
          autoComplete="current-password"
          aria-invalid={state.field === "password"}
          aria-describedby={state.field === "password" ? "login-feedback" : undefined}
          className={inputClass}
        />
      </div>
      <p id="login-feedback" role="status" className="rounded-(--control-radius) bg-(--out-surface) p-3 text-sm text-(--out) empty:hidden">{state.message}</p>
      <button type="submit" disabled={pending} className="h-11 w-full cursor-pointer rounded-(--control-radius) bg-(--accent) px-4 text-sm font-semibold text-white enabled:hover:bg-(--accent-hover) disabled:cursor-wait disabled:opacity-60">
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
