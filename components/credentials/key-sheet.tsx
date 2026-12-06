"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Search } from "lucide-react";
import Button from "@/components/_ui/button";
import Field from "@/components/_ui/field";
import Tag from "@/components/_ui/tag";
import { Input } from "@/components/_ui/input";
import { Textarea } from "@/components/_ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/_ui/sheet";
import { createApiKeyAction, updateKeyAction } from "@/app/actions";
import type { ServiceRow } from "@/server/google/discovery";

export type KeyDraft = { application: { type: "none" } | { type: "referrers"; values: string[] } | { type: "ips"; values: string[] } };

type Editing = { credentialId: string; label: string; services: string[]; application: KeyDraft["application"] };

const splitLines = (s: string) =>
  s
    .split(/[\n,]+/)
    .map((v) => v.trim())
    .filter(Boolean);

export default function KeySheet({
  open,
  onOpenChange,
  services,
  connectionId,
  projectNumber,
  editing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  services: ServiceRow[];
  connectionId: string;
  projectNumber: string;
  editing?: Editing;
}) {
  const [label, setLabel] = useState(editing?.label ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set(editing?.services ?? []));
  const [q, setQ] = useState("");
  const [appType, setAppType] = useState<"none" | "referrers" | "ips">(editing?.application.type ?? "none");
  const [values, setValues] = useState(editing && editing.application.type !== "none" ? editing.application.values.join("\n") : "");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, start] = useTransition();
  const requestId = useRef(crypto.randomUUID());

  const byId = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const candidates = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return services
      .filter((s) => !needle || s.title.toLowerCase().includes(needle) || s.id.toLowerCase().includes(needle))
      .slice(0, 40);
  }, [services, q]);
  const willEnable = [...picked].filter((id) => byId.get(id) && !byId.get(id)!.enabled);

  const submit = () =>
    start(async () => {
      setError(undefined);
      const application =
        appType === "none" ? ({ type: "none" } as const) : ({ type: appType, values: splitLines(values) } as const);
      const common = { label, services: [...picked], application, projectNumber, connectionId };
      const result = editing
        ? await updateKeyAction({ ...common, credentialId: editing.credentialId })
        : await createApiKeyAction({ ...common, requestId: requestId.current });
      if (!result.ok) return setError(result.error);
      if (!editing && "pending" in result && result.pending) {
        setDone("Google is still creating the key. It will appear here and in Activity when it’s ready.");
      } else if (!editing && "credentialId" in result && result.credentialId) {
        setDone("Key created and saved. Use Reveal key to copy it.");
      } else {
        setDone("Saved.");
      }
    });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-[480px]">
        <SheetHeader>
          <div>
            <SheetTitle>{editing ? "Edit key restrictions" : "Create API key"}</SheetTitle>
            <SheetDescription>Restricted keys limit the damage if one leaks.</SheetDescription>
          </div>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
          {done ? (
            <p role="status" className="border-(--tag-green-border) bg-(--tag-green-bg) text-(--tag-green-text) rounded-lg border px-3 py-2">
              {done}
            </p>
          ) : null}
          <Field label="Name" htmlFor="key-name">
            <Input id="key-name" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Maps for storefront" />
          </Field>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[13px] font-medium">Allowed APIs</legend>
            <div className="relative">
              <Search aria-hidden className="text-faint pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input aria-label="Search APIs" className="pl-9" placeholder="Search APIs" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {picked.size ? (
              <div className="flex flex-wrap gap-1">
                {[...picked].map((id) => (
                  <button key={id} type="button" onClick={() => setPicked((p) => new Set([...p].filter((x) => x !== id)))} aria-label={`Remove ${id}`}>
                    <Tag tone="purple">{byId.get(id)?.title ?? id} ✕</Tag>
                  </button>
                ))}
              </div>
            ) : null}
            <ul className="border-border max-h-52 overflow-y-auto rounded-lg border">
              {candidates.map((s) => (
                <li key={s.id}>
                  <label className="hover:bg-muted flex cursor-pointer items-center gap-2 px-3 py-2">
                    <input
                      type="checkbox"
                      className="accent-primary size-4"
                      checked={picked.has(s.id)}
                      onChange={() =>
                        setPicked((p) => {
                          const n = new Set(p);
                          if (n.has(s.id)) n.delete(s.id);
                          else n.add(s.id);
                          return n;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1 truncate">{s.title}</span>
                    {!s.enabled ? <span className="caption-style text-subtle">will be enabled</span> : null}
                  </label>
                </li>
              ))}
              {candidates.length === 0 ? <li className="text-subtle px-3 py-4 text-center">No APIs match.</li> : null}
            </ul>
            {willEnable.length && !editing ? (
              <p className="caption-style text-subtle">
                {willEnable.length} selected API{willEnable.length === 1 ? " is" : "s are"} off and will be enabled first, along with the API Keys API.
              </p>
            ) : null}
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[13px] font-medium">Where can it be used?</legend>
            {(
              [
                ["none", "Anywhere (not recommended)"],
                ["referrers", "Specific websites"],
                ["ips", "Specific server IP addresses"],
              ] as const
            ).map(([value, text]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2">
                <input type="radio" name="app-restriction" className="accent-primary size-4" checked={appType === value} onChange={() => setAppType(value)} />
                {text}
              </label>
            ))}
            {appType !== "none" ? (
              <Textarea
                aria-label={appType === "referrers" ? "Allowed websites" : "Allowed IP addresses"}
                placeholder={appType === "referrers" ? "https://example.com/*\nhttps://*.example.com/*" : "203.0.113.4\n198.51.100.0/24"}
                value={values}
                onChange={(e) => setValues(e.target.value)}
                rows={4}
              />
            ) : null}
          </fieldset>

          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <SheetFooter>
          <Button variant="secondary" size="md" onClick={() => onOpenChange(false)}>
            {done ? "Close" : "Cancel"}
          </Button>
          {!done ? (
            <Button variant="primary" size="md" disabled={pending} onClick={submit}>
              {pending ? (editing ? "Saving…" : "Creating…") : editing ? "Save changes" : "Create key"}
            </Button>
          ) : null}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
