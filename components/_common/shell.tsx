"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, Cloud, FolderKanban, LogOut, Menu, Search, Settings, Users } from "lucide-react";
import CommandPalette, { type PaletteProject } from "@/components/_common/command-palette";
import Button from "@/components/_ui/button";
import { ScrollArea } from "@/components/_ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/_ui/sheet";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Projects", icon: FolderKanban },
  { href: "/accounts", label: "Accounts", icon: Users },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" || pathname.startsWith("/projects") : pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarContent({ user, counts, onNavigate, onSearch }: { user: { name: string; email: string }; counts: { projects: number; accounts: number }; onNavigate?: () => void; onSearch: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const countFor: Record<string, number | undefined> = { "/": counts.projects, "/accounts": counts.accounts };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 p-3">
        <span className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-lg ">
          <Cloud aria-hidden className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="lead-style block truncate font-bold tracking-[-0.01em]">Cloud Console</span>
          <span className="caption-style text-subtle block truncate">Google accounts &amp; projects</span>
        </div>
      </div>

      <div className="px-2 pt-2">
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            onSearch();
          }}
          className="border-input bg-card text-subtle hover:text-foreground shadow-control flex h-8 w-full items-center gap-2 rounded-lg border px-2.5 transition-colors"
        >
          <Search aria-hidden className="size-3.5" />
          <span className="flex-1 text-left">Search or jump to…</span>
          <kbd aria-hidden>⌘K</kbd>
        </button>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <nav aria-label="Primary" className="p-2">
          <ul className="flex flex-col gap-0.5">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              const count = countFor[href];
              return (
                <li key={href}>
                  <Button
                    href={href}
                    variant="nav"
                    size="md"
                    data-active={active}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                    className="group h-8 gap-2 px-2.5"
                  >
                    <Icon
                      aria-hidden
                      className="text-subtle group-hover:text-icon group-data-[active=true]:text-white size-4 shrink-0 transition-colors duration-150"
                    />
                    <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                    {count ? <span className="caption-style text-subtle tabular-nums group-data-[active=true]:text-white/70">{count}</span> : null}
                  </Button>
                </li>
              );
            })}
          </ul>
        </nav>
      </ScrollArea>

      <div className="flex shrink-0 items-center gap-2 p-3">
        <span aria-hidden className="ds-round bg-foreground text-white grid size-8 shrink-0 place-items-center rounded-full text-[12px] font-bold uppercase">
          {(user.name || user.email).slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="lead-style truncate font-medium">{user.name}</p>
          <p className="caption-style text-subtle truncate">{user.email}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Sign out"
          onClick={async () => {
            await authClient.signOut();
            router.replace("/sign-in");
            router.refresh();
          }}
        >
          <LogOut className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export default function Shell({
  user,
  counts,
  projects,
  children,
}: {
  user: { name: string; email: string };
  counts: { projects: number; accounts: number };
  projects: PaletteProject[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  return (
    <main className="bg-background flex h-dvh max-w-full overflow-hidden">
      <aside className="relative hidden w-(--sidebar-width) shrink-0 lg:flex lg:flex-col">
        <SidebarContent user={user} counts={counts} onSearch={() => setPalette(true)} />
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="border-sidebar-border bg-sidebar w-[254px] max-w-[85vw]">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">Cloud Console sections</SheetDescription>
          <SidebarContent user={user} counts={counts} onNavigate={() => setOpen(false)} onSearch={() => setPalette(true)} />
        </SheetContent>
      </Sheet>

      <section className="bg-card shadow-card flex min-h-0 min-w-0 flex-1 flex-col lg:my-2 lg:mr-2">
        <div className="border-border flex h-12 shrink-0 items-center gap-2 border-b px-3 lg:hidden">
          <Button variant="ghost" size="icon" aria-label="Open navigation" onClick={() => setOpen(true)}>
            <Menu className="size-4" />
          </Button>
          <Link href="/" className="lead-style flex-1 font-medium">
            Cloud Console
          </Link>
          <Button variant="ghost" size="icon" aria-label="Search" onClick={() => setPalette(true)}>
            <Search className="size-4" />
          </Button>
        </div>
        {children}
      </section>
      <CommandPalette projects={projects} open={palette} onOpenChange={setPalette} />
    </main>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  className,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className={cn("border-border shrink-0 border-b", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h1 className="truncate">{title}</h1>
          {description ? <p className="text-subtle mt-1 truncate">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </header>
  );
}

export function PageBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className={cn("mx-auto w-full max-w-[1100px] px-4 py-5 sm:px-6", className)}>{children}</div>
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="border-border mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
      <h2>{title}</h2>
      <p className="text-subtle">{body}</p>
      {action}
    </div>
  );
}
