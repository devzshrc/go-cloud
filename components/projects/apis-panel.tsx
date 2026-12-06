"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { MoreHorizontal, Search } from "lucide-react";
import Button from "@/components/_ui/button";
import Tag from "@/components/_ui/tag";
import { Input } from "@/components/_ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/_ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/_ui/dropdown-menu";
import { disableApiAction, enableApisAction } from "@/app/actions";
import type { ServiceRow } from "@/server/google/discovery";
import { cn } from "@/lib/utils";

type Filter = "enabled" | "available" | "all";
const PAGE = 100;

export default function ApisPanel({ services, connectionId, projectNumber }: { services: ServiceRow[]; connectionId: string; projectNumber: string }) {
  const [filter, setFilter] = useState<Filter>("enabled");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [review, setReview] = useState(false);
  const [disable, setDisable] = useState<ServiceRow | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string }>();
  const [pending, start] = useTransition();
  const requestId = useRef(crypto.randomUUID());

  const enabledCount = services.filter((s) => s.enabled).length;
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return services.filter(
      (s) =>
        (filter === "all" || (filter === "enabled") === s.enabled) &&
        (!needle || s.title.toLowerCase().includes(needle) || s.id.toLowerCase().includes(needle)),
    );
  }, [services, filter, q]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const run = (fn: () => Promise<{ ok: boolean; error?: string; pending?: boolean; message?: string }>, done: () => void) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        requestId.current = crypto.randomUUID();
        setMessage({ tone: "ok", text: r.pending ? "Google is still applying this. Reload in a moment to see the result." : (r.message ?? "Done.") });
        done();
      } else {
        setMessage({ tone: "error", text: r.error ?? "Something went wrong." });
      }
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Filter APIs" className="bg-muted flex rounded-lg p-0.5">
          {(
            [
              ["enabled", `Enabled · ${enabledCount}`],
              ["available", `Available · ${services.length - enabledCount}`],
              ["all", "All"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={filter === value}
              onClick={() => {
                setFilter(value);
                setLimit(PAGE);
              }}
              className={cn(
                "h-7 rounded-md px-3 text-[13px] font-medium transition-colors",
                filter === value ? "bg-card text-foreground shadow-control" : "text-subtle hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search aria-hidden className="text-faint pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input aria-label="Search APIs" placeholder="Search by name or service ID" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {selected.size ? (
          <Button variant="primary" size="md" onClick={() => setReview(true)}>
            Review &amp; enable {selected.size}
          </Button>
        ) : null}
      </div>

      {message ? (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={cn(
            "rounded-lg border px-3 py-2",
            message.tone === "error"
              ? "border-(--tag-red-border) bg-(--tag-red-bg) text-(--tag-red-text)"
              : "border-(--tag-green-border) bg-(--tag-green-bg) text-(--tag-green-text)",
          )}
        >
          {message.text}
        </p>
      ) : null}

      <ul className="border-border bg-card shadow-card rounded-xl border">
        {rows.slice(0, limit).map((s) => (
          <li key={s.id} className="border-border flex items-center gap-3 border-b px-4 py-3 last:border-b-0">
            {!s.enabled ? (
              <input
                type="checkbox"
                aria-label={`Select ${s.title}`}
                checked={selected.has(s.id)}
                onChange={() => toggle(s.id)}
                className="accent-primary size-4 shrink-0"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="lead-style truncate font-medium">{s.title}</p>
              <p className="caption-style text-subtle truncate font-mono">{s.id}</p>
            </div>
            {s.enabled ? (
              <>
                <Tag tone="green">Enabled</Tag>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.title}`}>
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem className="text-destructive" onSelect={() => setDisable(s)}>
                      Disable API
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSelected(new Set([s.id]));
                  setReview(true);
                }}
              >
                Enable
              </Button>
            )}
          </li>
        ))}
        {rows.length === 0 ? <li className="text-subtle px-4 py-10 text-center">No APIs match.</li> : null}
      </ul>
      {rows.length > limit ? (
        <Button variant="secondary" size="md" className="self-center" onClick={() => setLimit((l) => l + PAGE)}>
          Show more ({rows.length - limit} left)
        </Button>
      ) : null}

      <Dialog open={review} onOpenChange={setReview}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enable {selected.size} API{selected.size === 1 ? "" : "s"}?</DialogTitle>
            <DialogDescription>Google applies up to 20 at once, and all or none. Calls may return 403 for a minute or two afterward.</DialogDescription>
          </DialogHeader>
          <ul className="max-h-64 overflow-y-auto px-6 py-3">
            {[...selected].map((id) => (
              <li key={id} className="py-1 font-mono text-[13px]">
                {id}
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="secondary" size="md" onClick={() => setReview(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={pending}
              onClick={() =>
                run(
                  () => enableApisAction({ connectionId, projectNumber, serviceIds: [...selected], requestId: requestId.current }),
                  () => {
                    setSelected(new Set());
                    setReview(false);
                  },
                )
              }
            >
              {pending ? "Enabling…" : "Enable"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={disable !== null} onOpenChange={(o) => !o && setDisable(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disable {disable?.title}?</DialogTitle>
            <DialogDescription>
              Anything that calls <span className="font-mono">{disable?.id}</span> from this project will start failing. Google refuses if other enabled APIs depend on it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" size="md" onClick={() => setDisable(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="md"
              disabled={pending}
              onClick={() =>
                disable &&
                run(
                  () => disableApiAction({ connectionId, projectNumber, serviceId: disable.id, requestId: requestId.current }),
                  () => setDisable(null),
                )
              }
            >
              {pending ? "Disabling…" : "Disable API"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
