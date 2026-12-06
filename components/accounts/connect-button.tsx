"use client";

import { useState, useTransition } from "react";
import { Plus, RotateCw } from "lucide-react";
import Button from "@/components/_ui/button";
import { connectAccountAction } from "@/app/actions";

export default function ConnectButton({
  reconnectId,
  label = "Connect Google account",
  variant = "primary",
  size = "md",
}: {
  reconnectId?: string;
  label?: string;
  variant?: "primary" | "secondary";
  size?: "sm" | "md";
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        variant={variant}
        size={size}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(undefined);
            const result = await connectAccountAction(reconnectId);
            if (result?.error) setError(result.error);
          })
        }
      >
        {reconnectId ? <RotateCw className="size-3.5" /> : <Plus className="size-4" />}
        {pending ? "Opening Google…" : label}
      </Button>
      {error ? (
        <span role="alert" className="caption-style text-destructive max-w-72 text-right">
          {error}
        </span>
      ) : null}
    </span>
  );
}
