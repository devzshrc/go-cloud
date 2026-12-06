"use client";

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import Button from "@/components/_ui/button";
import { refreshAllAction } from "@/app/actions";

export default function RefreshAll() {
  const [pending, start] = useTransition();
  return (
    <Button variant="secondary" size="md" disabled={pending} onClick={() => start(async () => void (await refreshAllAction()))}>
      <RefreshCw className={`size-3.5 ${pending ? "animate-spin" : ""}`} />
      Refresh all
    </Button>
  );
}
