"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, Copy, FolderKanban, KeyRound, Plug, Settings, Users } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/_ui/dialog";
import { cn } from "@/lib/utils";

export type PaletteProject = { number: string; id: string; name: string };

type Item = {
  id: string;
  group: "Go to" | "Projects" | "Actions";
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  keywords: string;
  run: () => void;
};

/** ⌘K / Ctrl+K from anywhere. Every destination and the two things developers do most are one keystroke away. */
export default function CommandPalette({ projects, open, onOpenChange }: { projects: PaletteProject[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const items = useMemo<Item[]>(() => {
    const go = (href: string) => () => router.push(href);
    const copy = (value: string) => () => void navigator.clipboard.writeText(value).catch(() => undefined);
    const base: Item[] = [
      { id: "p", group: "Go to", label: "Projects", icon: FolderKanban, keywords: "home list", run: go("/") },
      { id: "a", group: "Go to", label: "Accounts", icon: Users, keywords: "google connected", run: go("/accounts") },
      { id: "h", group: "Go to", label: "Activity", icon: Activity, keywords: "log history audit", run: go("/activity") },
      { id: "s", group: "Go to", label: "Settings", icon: Settings, keywords: "oauth client redirect", run: go("/settings") },
      { id: "c", group: "Actions", label: "Connect a Google account", icon: Plug, keywords: "add sign in link", run: go("/accounts") },
    ];
    for (const p of projects) {
      base.push({ id: `p-${p.number}`, group: "Projects", label: p.name, hint: p.id, icon: FolderKanban, keywords: `${p.id} ${p.number}`, run: go(`/projects/${p.number}`) });
    }
    for (const p of projects.slice(0, 8)) {
      base.push({ id: `k-${p.number}`, group: "Actions", label: `Create an API key in ${p.name}`, hint: p.id, icon: KeyRound, keywords: "new key credential", run: go(`/projects/${p.number}/credentials?setup=key`) });
      base.push({ id: `i-${p.number}`, group: "Actions", label: `Copy project ID of ${p.name}`, hint: p.id, icon: Copy, keywords: "clipboard id", run: copy(p.id) });
    }
    return base;
  }, [projects, router]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items.filter((i) => i.group !== "Projects" || projects.length <= 6).slice(0, 12);
    const words = needle.split(/\s+/);
    return items.filter((i) => words.every((w) => `${i.label} ${i.hint ?? ""} ${i.keywords}`.toLowerCase().includes(w))).slice(0, 30);
  }, [items, q, projects.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const choose = (item: Item | undefined) => {
    if (!item) return;
    onOpenChange(false);
    item.run();
  };

  let lastGroup = "";
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setQ("");
          setCursor(0);
        }
      }}
    >
      <DialogContent className="top-[18%] max-w-[560px] translate-y-0 [&>button]:hidden" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">Search pages, projects and actions</DialogDescription>
        <div className="border-border flex items-center gap-3 border-b px-4">
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls="palette-list"
            aria-activedescendant={results[cursor] ? `palette-${results[cursor].id}` : undefined}
            aria-label="Search pages, projects and actions"
            placeholder="Search projects, or type a command…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setCursor((c) => Math.min(c + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setCursor((c) => Math.max(c - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                choose(results[cursor]);
              }
            }}
            className="placeholder:text-faint h-12 min-w-0 flex-1 bg-transparent text-[14px] outline-none"
          />
          <kbd aria-hidden>esc</kbd>
        </div>
        <ul id="palette-list" role="listbox" ref={listRef} className="max-h-[320px] overflow-y-auto overscroll-contain p-2">
          {results.length === 0 ? (
            <li className="text-subtle px-3 py-8 text-center">No match for “{q}”. Try a project name or ID.</li>
          ) : (
            results.map((item, index) => {
              const header = item.group !== lastGroup;
              lastGroup = item.group;
              const Icon = item.icon;
              return (
                <li key={item.id} role="presentation">
                  {header ? <p className="eyebrow-style text-faint px-3 pt-2 pb-1.5">{item.group}</p> : null}
                  <div
                    id={`palette-${item.id}`}
                    role="option"
                    aria-selected={index === cursor}
                    data-index={index}
                    onMouseMove={() => setCursor(index)}
                    onClick={() => choose(item)}
                    className={cn("flex h-9 cursor-pointer items-center gap-3 rounded-lg px-3", index === cursor && "bg-accent")}
                  >
                    <Icon aria-hidden className="text-icon size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.hint ? <span className="text-faint truncate font-mono text-[12px]">{item.hint}</span> : null}
                    {index === cursor ? <ArrowRight aria-hidden className="text-subtle size-3.5 shrink-0" /> : null}
                  </div>
                </li>
              );
            })
          )}
        </ul>
        <div className="border-border text-subtle caption-style flex items-center gap-3 border-t px-4 py-2">
          <span className="flex items-center gap-1"><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span className="flex items-center gap-1"><kbd>↵</kbd> open</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
