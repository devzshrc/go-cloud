"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/_ui/select";
import { PageHeader } from "@/components/_common/shell";
import { cn } from "@/lib/utils";

type Account = { id: string; email: string; label: string | null; status: string };

export default function ProjectHeader({
  number,
  name,
  projectId,
  accounts,
  actorId,
}: {
  number: string;
  name: string;
  projectId: string;
  accounts: Account[];
  actorId: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const base = `/projects/${number}`;
  const qs = `?as=${encodeURIComponent(actorId)}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/apis`, label: "APIs" },
    { href: `${base}/credentials`, label: "Credentials" },
  ];

  return (
    <PageHeader
      title={name}
      description={
        <span className="font-mono text-[13px]">
          {projectId} · {number}
        </span>
      }
      actions={
        <div className="flex items-center gap-2">
          <span className="caption-style text-subtle">Acting as</span>
          <Select value={actorId} onValueChange={(id) => router.replace(`${pathname}?as=${encodeURIComponent(id)}`)}>
            <SelectTrigger aria-label="Acting account" className="w-60">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id} disabled={a.status !== "active"}>
                  {a.label || a.email}
                  {a.status !== "active" ? " (reconnect)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      }
    >
      <nav aria-label="Project sections" className="flex gap-4 px-4 sm:px-6">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <Link
              key={t.href}
              href={`${t.href}${qs}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative -mb-px border-b-2 py-2 text-[14px] font-bold transition-colors",
                active ? "border-brand-accent text-foreground" : "text-subtle hover:text-foreground border-transparent",
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
    </PageHeader>
  );
}
