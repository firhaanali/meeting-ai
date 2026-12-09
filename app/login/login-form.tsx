"use client";

import { useActionState } from "react";
import { buttonPrimary, input } from "@/components/ui";
import { loginAction } from "./actions";

export function LoginForm() {
  const [error, action, pending] = useActionState(loginAction, null);

  return (
    <form action={action} className="space-y-4">
      <label className="block space-y-1.5">
        <span className="text-[13px] text-fg2">Username</span>
        <input name="username" autoComplete="username" required className={input} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-[13px] text-fg2">Password</span>
        <input name="password" type="password" autoComplete="current-password" required className={input} />
      </label>
      {error && <p className="text-[13px] text-negative">{error}</p>}
      <button type="submit" disabled={pending} className={`${buttonPrimary} w-full`}>
        {pending ? "Masuk…" : "Masuk"}
      </button>
    </form>
  );
}
