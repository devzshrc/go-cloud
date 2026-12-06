"use client";

import { useState, useTransition } from "react";
import { MoreHorizontal, RefreshCw } from "lucide-react";
import Button from "@/components/_ui/button";
import Tag from "@/components/_ui/tag";
import { Input } from "@/components/_ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/_ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/_ui/dropdown-menu";
import ConnectButton from "@/components/accounts/connect-button";
import { disconnectAccountAction, lookupProjectAction, refreshAccountAction, renameAccountAction } from "@/app/actions";

export type AccountView = {
  id: string;
  email: string;
  label: string | null;
  status: "active" | "needs_reconnect";
  project_count: number;
  last_discovery_at: string | null;
  last_error: string | null;
};

export default function AccountRow({ account }: { account: AccountView }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string }>();
  const [dialog, setDialog] = useState<"rename" | "lookup" | "disconnect" | null>(null);
  const [text, setText] = useState("");

  const reconnect = account.status === "needs_reconnect";
  const refreshed = account.last_discovery_at
    ? new Date(account.last_discovery_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : "never";

  return (
    <li className="border-border flex flex-col gap-2 border-b px-4 py-3 last:border-b-0 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="lead-style truncate font-medium">{account.label || account.email}</span>
          <Tag tone={reconnect ? "amber" : "green"}>{reconnect ? "Needs reconnect" : "Connected"}</Tag>
        </div>
        <p className="caption-style text-subtle mt-1 truncate">
          {account.label ? `${account.email} · ` : ""}
          {account.project_count} project{account.project_count === 1 ? "" : "s"} · refreshed {refreshed}
        </p>
        {account.last_error ? (
          <p className="caption-style text-destructive mt-1">{account.last_error}</p>
        ) : null}
        {note ? (
          <p role="status" className={`caption-style mt-1 ${note.tone === "error" ? "text-destructive" : "text-trend"}`}>
            {note.text}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {reconnect ? <ConnectButton reconnectId={account.id} label="Reconnect" size="sm" /> : null}
        <Button
          variant="secondary"
          size="sm"
          disabled={pending || reconnect}
          onClick={() =>
            start(async () => {
              const r = await refreshAccountAction(account.id);
              setNote(r?.error ? { tone: "error", text: r.error } : { tone: "ok", text: r?.message ?? "Refreshed." });
            })
          }
        >
          <RefreshCw className={`size-3.5 ${pending ? "animate-spin" : ""}`} />
          Refresh
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`More actions for ${account.email}`}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={() => {
                setText(account.label ?? "");
                setDialog("rename");
              }}
            >
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                setText("");
                setDialog("lookup");
              }}
            >
              Look up a project by ID
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onSelect={() => setDialog("disconnect")}>
              Disconnect
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          {dialog === "disconnect" ? (
            <>
              <DialogHeader>
                <DialogTitle>Disconnect {account.email}?</DialogTitle>
                <DialogDescription>
                  This deletes the saved Google grant from this dashboard. Saved keys and secrets stay. To revoke Google’s side too, remove
                  this app in your Google Account’s security settings.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="secondary" size="md" onClick={() => setDialog(null)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="md"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      await disconnectAccountAction(account.id);
                      setDialog(null);
                    })
                  }
                >
                  Disconnect
                </Button>
              </DialogFooter>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                  if (dialog === "rename") {
                    await renameAccountAction(account.id, text);
                    setDialog(null);
                  } else {
                    const r = await lookupProjectAction(account.id, text);
                    setNote(r?.error ? { tone: "error", text: r.error } : { tone: "ok", text: "Project added." });
                    setDialog(null);
                  }
                });
              }}
            >
              <DialogHeader>
                <DialogTitle>{dialog === "rename" ? "Rename account" : "Look up a project"}</DialogTitle>
                <DialogDescription>
                  {dialog === "rename"
                    ? "A local label shown beside the email. It doesn’t change anything in Google."
                    : "Google’s project search can lag behind new projects. Enter a project ID or number to add it directly."}
                </DialogDescription>
              </DialogHeader>
              <div className="px-6 py-4">
                <Input
                  autoFocus
                  aria-label={dialog === "rename" ? "Label" : "Project ID or number"}
                  placeholder={dialog === "rename" ? "e.g. Work" : "my-project-123"}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </div>
              <DialogFooter>
                <Button variant="secondary" size="md" onClick={() => setDialog(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="md" disabled={pending || (dialog === "lookup" && !text.trim())}>
                  {dialog === "rename" ? "Save" : "Look up"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </li>
  );
}
