"use client";

import { useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import Button from "@/components/_ui/button";
import CredentialsPanel, { type CredentialView } from "@/components/credentials/credentials-panel";
import KeySheet from "@/components/credentials/key-sheet";
import OAuthSetupSheet from "@/components/credentials/oauth-setup-sheet";
import type { ServiceRow } from "@/server/google/discovery";

export default function CredentialsView({
  credentials,
  services,
  servicesError,
  connectionId,
  projectNumber,
  projectId,
  initialSetup,
}: {
  credentials: CredentialView[];
  services: ServiceRow[];
  servicesError?: string;
  connectionId: string;
  projectNumber: string;
  projectId: string;
  initialSetup?: "key" | "oauth";
}) {
  const [sheet, setSheet] = useState<"key" | "oauth" | null>(initialSetup ?? null);
  // A fresh key each time a sheet opens, so its form starts clean.
  const [openCount, setOpenCount] = useState(0);
  const open = (s: "key" | "oauth") => {
    setOpenCount((n) => n + 1);
    setSheet(s);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="md" onClick={() => open("key")}>
          <KeyRound className="size-4" />
          Create API key
        </Button>
        <Button variant="secondary" size="md" onClick={() => open("oauth")}>
          <ShieldCheck className="size-4" />
          Set up OAuth sign-in
        </Button>
      </div>
      {servicesError ? (
        <p role="alert" className="border-(--tag-amber-border) bg-(--tag-amber-bg) text-(--tag-amber-text) rounded-lg border px-3 py-2">
          Couldn’t read this project’s APIs ({servicesError}). You can still save credentials, but enabling APIs may fail.
        </p>
      ) : null}

      <CredentialsPanel credentials={credentials} services={services} connectionId={connectionId} projectNumber={projectNumber} />

      {sheet === "key" ? (
        <KeySheet key={openCount} open onOpenChange={(o) => !o && setSheet(null)} services={services} connectionId={connectionId} projectNumber={projectNumber} />
      ) : null}
      {sheet === "oauth" ? (
        <OAuthSetupSheet
          key={openCount}
          open
          onOpenChange={(o) => !o && setSheet(null)}
          services={services}
          connectionId={connectionId}
          projectNumber={projectNumber}
          projectId={projectId}
        />
      ) : null}
    </div>
  );
}
