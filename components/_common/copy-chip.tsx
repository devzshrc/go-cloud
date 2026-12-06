"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/** Monospace value that copies on click. IDs are things developers paste, so the whole chip is the target. */
export default function CopyChip({ value, label, className }: { value: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          /* clipboard unavailable: the value stays selectable */
        }
      }}
      className={cn(
        "group text-subtle hover:text-foreground hover:bg-accent inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 font-mono text-[13px] transition-colors",
        className,
      )}
    >
      <span className="truncate">{value}</span>
      {copied ? (
        <Check aria-hidden className="text-success size-3 shrink-0" />
      ) : (
        <Copy aria-hidden className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
      )}
      <span role="status" className="sr-only">{copied ? "Copied" : ""}</span>
    </button>
  );
}
