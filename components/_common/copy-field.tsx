"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import Button from "@/components/_ui/button";

export default function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-medium">{label}</span>
      <div className="border-input bg-muted flex items-center gap-2 rounded-lg border py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-[13px]">{value}</code>
        <Button
          variant="secondary"
          size="sm"
          aria-label={`Copy ${label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              /* clipboard unavailable: the value is still selectable */
            }
          }}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}
