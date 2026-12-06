"use client";

import { useState, useTransition } from "react";
import { Eye, KeyRound, MoreHorizontal, ShieldCheck } from "lucide-react";
import Button from "@/components/_ui/button";
import Tag from "@/components/_ui/tag";
import { authClient } from "@/lib/auth-client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/_ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/_ui/dropdown-menu";
import { forgetCredentialAction, retryKeySaveAction, revokeKeyAction } from "@/app/actions";
import KeySheet, { type KeyDraft } from "@/components/credentials/key-sheet";
import type { ServiceRow } from "@/server/google/discovery";

export type CredentialView = {
  id: string;
  kind: "api_key" | "oauth_client";
  label: string;
  status: "active" | "save_pending" | "revoked";
  created_at: string;
  metadata: { services?: string[]; application?: KeyDraft["application"]; clientId?: string; redirectUris?: string[]; recipe?: string | null };
};

function describeApplication(a?: KeyDraft["application"]) {
  if (!a || a.type === "none") return "Any application";
  return `${a.type === "referrers" ? "Websites" : "IP addresses"}: ${a.values.join(", ")}`;
}

export default function CredentialsPanel({
  credentials,
  services,
  connectionId,
  projectNumber,
}: {
  credentials: CredentialView[];
  services: ServiceRow[];
  connectionId: string;
  projectNumber: string;
}) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string }>();
  const [reveal, setReveal] = useState<CredentialView | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [needsGoogle, setNeedsGoogle] = useState(false);
  const [revealError, setRevealError] = useState<string>();
  const [confirm, setConfirm] = useState<{ kind: "revoke" | "forget"; cred: CredentialView } | null>(null);
  const [editing, setEditing] = useState<CredentialView | null>(null);

  const closeReveal = () => {
    setReveal(null);
    setRevealed(null);
    setNeedsGoogle(false);
    setRevealError(undefined);
  };

  const submitReveal = () =>
    start(async () => {
      setRevealError(undefined);
      try {
        const res = await fetch(`/api/credentials/${reveal!.id}/reveal`, {
          method: "POST",
          cache: "no-store",
        });
        const body = (await res.json()) as { value?: string; error?: string; reauth?: boolean };
        setNeedsGoogle(Boolean(body.reauth));
        if (!res.ok || !body.value) setRevealError(body.error ?? "Could not reveal.");
        else {
          setRevealed(body.value);
          setNeedsGoogle(false);
        }
      } catch {
        setRevealError("Network error. Try again.");
      }
    });

  const live = credentials.filter((c) => c.status !== "revoked");
  const revoked = credentials.filter((c) => c.status === "revoked");

  return (
    <div className="flex flex-col gap-3">
      {note ? (
        <p
          role={note.tone === "error" ? "alert" : "status"}
          className={
            note.tone === "error"
              ? "border-(--tag-red-border) bg-(--tag-red-bg) text-(--tag-red-text) rounded-lg border px-3 py-2"
              : "border-(--tag-green-border) bg-(--tag-green-bg) text-(--tag-green-text) rounded-lg border px-3 py-2"
          }
        >
          {note.text}
        </p>
      ) : null}

      {live.length === 0 ? (
        <p className="text-subtle border-border rounded-xl border border-dashed px-4 py-10 text-center">
          No saved credentials for this project yet.
        </p>
      ) : (
        <ul className="border-border bg-card shadow-card rounded-xl border">
          {live.map((c) => (
            <li key={c.id} className="border-border flex flex-col gap-2 border-b px-4 py-3 last:border-b-0 sm:flex-row sm:items-center">
              <span className="bg-muted text-icon grid size-8 shrink-0 place-items-center rounded-lg">
                {c.kind === "api_key" ? <KeyRound className="size-4" /> : <ShieldCheck className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="lead-style truncate font-medium">{c.label}</span>
                  <Tag tone="purple">{c.kind === "api_key" ? "API key" : "OAuth client"}</Tag>
                  {c.status === "save_pending" ? <Tag tone="amber">Key created · Save pending</Tag> : null}
                </div>
                <p className="caption-style text-subtle mt-1 break-words">
                  {c.kind === "api_key"
                    ? `${(c.metadata.services ?? []).join(", ") || "No API restriction"} · ${describeApplication(c.metadata.application)}`
                    : `Client ID ${c.metadata.clientId ?? "—"} · saved here, confirmed by you`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {c.status === "save_pending" ? (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await retryKeySaveAction(connectionId, c.id, projectNumber);
                        setNote(r.ok ? { tone: "ok", text: "Saved." } : { tone: "error", text: r.error });
                      })
                    }
                  >
                    Retry save
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => setReveal(c)}>
                    <Eye className="size-3.5" />
                    {c.kind === "api_key" ? "Reveal key" : "Reveal secret"}
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`Actions for ${c.label}`}>
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {c.kind === "api_key" ? <DropdownMenuItem onSelect={() => setEditing(c)}>Edit restrictions</DropdownMenuItem> : null}
                    <DropdownMenuItem onSelect={() => setConfirm({ kind: "forget", cred: c })}>Remove from dashboard</DropdownMenuItem>
                    {c.kind === "api_key" ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive" onSelect={() => setConfirm({ kind: "revoke", cred: c })}>
                          Delete in Google
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </li>
          ))}
        </ul>
      )}

      {revoked.length ? (
        <details className="text-subtle">
          <summary className="cursor-pointer">{revoked.length} deleted key{revoked.length === 1 ? "" : "s"}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {revoked.map((c) => (
              <li key={c.id} className="caption-style">
                {c.label} · deleted
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <Dialog open={reveal !== null} onOpenChange={(o) => !o && closeReveal()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{revealed ? reveal?.label : `Reveal “${reveal?.label}”?`}</DialogTitle>
            <DialogDescription>
              {revealed ? "Copy it now. It won’t stay on screen." : "You may be asked to verify with Google again. The reveal is logged without the value."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-3 px-6 py-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!revealed) submitReveal();
            }}
          >
            {revealed ? (
              <div className="border-input bg-muted flex items-center gap-2 rounded-lg border py-1 pr-1 pl-3">
                <code className="min-w-0 flex-1 font-mono text-[13px] break-all select-all">{revealed}</code>
                <Button variant="secondary" size="sm" onClick={() => navigator.clipboard.writeText(revealed).catch(() => undefined)}>
                  Copy
                </Button>
              </div>
            ) : (
              <>
                {revealError ? (
                  <p role="alert" className="text-destructive">
                    {revealError}
                  </p>
                ) : null}
                {needsGoogle ? (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => authClient.signIn.social({ provider: "google", callbackURL: window.location.pathname + window.location.search })}
                  >
                    Verify with Google
                  </Button>
                ) : null}
              </>
            )}
            <DialogFooter className="-mx-6 -mb-4 mt-1">
              <Button variant="secondary" size="md" onClick={closeReveal}>
                {revealed ? "Done" : "Cancel"}
              </Button>
              {!revealed ? (
                <Button type="submit" variant="primary" size="md" disabled={pending}>
                  Reveal
                </Button>
              ) : null}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirm?.kind === "revoke" ? `Delete “${confirm.cred.label}” in Google?` : `Remove “${confirm?.cred.label}”?`}</DialogTitle>
            <DialogDescription>
              {confirm?.kind === "revoke"
                ? "The key stops working immediately for anything using it. This can’t be undone."
                : confirm?.cred.kind === "api_key"
                  ? "Only the dashboard’s copy is deleted. The key keeps working in Google until you delete it there."
                  : "Only the dashboard’s copy is deleted. The client stays in Google Auth Platform."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" size="md" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="md"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r =
                    confirm!.kind === "revoke"
                      ? await revokeKeyAction(connectionId, confirm!.cred.id, projectNumber)
                      : await forgetCredentialAction(confirm!.cred.id, projectNumber);
                  setNote(r.ok ? { tone: "ok", text: confirm!.kind === "revoke" ? "Key deleted in Google." : "Removed from the dashboard." } : { tone: "error", text: r.error });
                  setConfirm(null);
                })
              }
            >
              {confirm?.kind === "revoke" ? "Delete key" : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {editing ? (
        <KeySheet
          open
          onOpenChange={(o) => !o && setEditing(null)}
          services={services}
          connectionId={connectionId}
          projectNumber={projectNumber}
          editing={{
            credentialId: editing.id,
            label: editing.label,
            services: editing.metadata.services ?? [],
            application: editing.metadata.application ?? { type: "none" },
          }}
        />
      ) : null}
    </div>
  );
}
