"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/_ui/input";
import CopyChip from "@/components/_common/copy-chip";
import Tag from "@/components/_ui/tag";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/_ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/_ui/table";
import type { ProjectSummary } from "@/server/projects";

type Account = { id: string; email: string; label: string | null };

export default function ProjectsTable({ projects, accounts }: { projects: ProjectSummary[]; accounts: Account[] }) {
  const [q, setQ] = useState("");
  const [account, setAccount] = useState("all");
  const search = useRef<HTMLInputElement>(null);

  // "/" focuses search, like every tool developers already use.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return projects.filter((p) => {
      if (account !== "all" && !p.accounts.some((a) => a.id === account)) return false;
      if (!needle) return true;
      return [p.name, p.project_id, p.project_number, ...p.accounts.flatMap((a) => [a.email, a.label ?? ""])]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [projects, q, account]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search aria-hidden className="text-faint pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            ref={search}
            aria-label="Search projects"
            placeholder="Filter by name, ID, or account"
            className="pr-9 pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <kbd aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2">/</kbd>
        </div>
        {accounts.length > 1 ? (
          <Select value={account} onValueChange={setAccount}>
            <SelectTrigger aria-label="Filter by account" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All accounts</SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.label || a.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      <div className="border-border overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Project ID</TableHead>
              <TableHead>Number</TableHead>
              <TableHead>Accounts with access</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => (
              <TableRow key={p.project_number}>
                <TableCell>
                  <Link href={`/projects/${p.project_number}`} className="text-foreground font-medium hover:text-brand-accent-text focus-visible:text-brand-accent-text">
                    {p.name}
                  </Link>
                </TableCell>
                <TableCell><CopyChip value={p.project_id} label="project ID" className="-ml-1.5" /></TableCell>
                <TableCell><CopyChip value={p.project_number} label="project number" className="-ml-1.5 tabular-nums" /></TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {p.accounts.map((a) => (
                      <Tag key={a.id} tone={a.status === "active" ? "neutral" : "amber"} className="max-w-56">
                        <span className="truncate">{a.label || a.email}</span>
                      </Tag>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-subtle py-10 text-center">
                  No projects match “{q}”. If a project is missing, connect an account that can see it.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
