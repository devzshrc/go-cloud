"use client";

import { useActionState } from "react";
import Button from "@/components/_ui/button";
import Field from "@/components/_ui/field";
import { Input } from "@/components/_ui/input";
import { saveOAuthAppAction } from "@/app/actions";

export default function OAuthAppForm({ configured }: { configured: boolean }) {
  const [state, action, pending] = useActionState(saveOAuthAppAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Client ID" htmlFor="clientId">
        <Input id="clientId" name="clientId" placeholder="123456789-abc.apps.googleusercontent.com" autoComplete="off" required />
      </Field>
      <Field label="Client secret" htmlFor="clientSecret" hint={configured ? "Saving replaces the stored secret." : undefined}>
        <Input id="clientSecret" name="clientSecret" type="password" autoComplete="off" required />
      </Field>
      {state?.error ? (
        <p role="alert" className="text-destructive">
          {state.error}
        </p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="text-trend">
          {state.message}
        </p>
      ) : null}
      <div>
        <Button type="submit" variant="primary" size="md" disabled={pending}>
          {pending ? "Saving…" : configured ? "Replace credentials" : "Save credentials"}
        </Button>
      </div>
    </form>
  );
}
