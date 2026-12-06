"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Check, ExternalLink } from "lucide-react";
import Button from "@/components/_ui/button";
import Field from "@/components/_ui/field";
import Tag from "@/components/_ui/tag";
import { Input } from "@/components/_ui/input";
import { Textarea } from "@/components/_ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/_ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/_ui/sheet";
import CopyField from "@/components/_common/copy-field";
import { enableApisAction, saveOAuthClientAction } from "@/app/actions";
import { RECIPES, consoleLinks } from "@/lib/recipes";
import type { ServiceRow } from "@/server/google/discovery";

function Step({ n, title, state, children }: { n: number; title: string; state: "done" | "todo"; children: React.ReactNode }) {
  return (
    <section className="flex gap-3">
      <span
        className={`mt-0.5 grid size-6 shrink-0 place-items-center text-[12px] font-medium ${
          state === "done" ? "bg-(--tag-green-bg) text-(--tag-green-text)" : "bg-muted text-subtle"
        }`}
      >
        {state === "done" ? <Check className="size-3.5" /> : n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <h3 className="font-medium">{title}</h3>
        {children}
      </div>
    </section>
  );
}

export default function OAuthSetupSheet({
  open,
  onOpenChange,
  services,
  connectionId,
  projectNumber,
  projectId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  services: ServiceRow[];
  connectionId: string;
  projectNumber: string;
  projectId: string;
}) {
  const [recipeId, setRecipeId] = useState("drive");
  const [extra, setExtra] = useState("");
  const [redirect, setRedirect] = useState("");
  const [confirmed, setConfirmed] = useState({ branding: false, audience: false, scopes: false, client: false });
  const [enabledNow, setEnabledNow] = useState(false);
  const [label, setLabel] = useState("");
  const [mode, setMode] = useState<"json" | "manual">("json");
  const [json, setJson] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const requestId = useRef(crypto.randomUUID());

  const recipe = RECIPES.find((r) => r.id === recipeId)!;
  const wanted = useMemo(() => [...new Set([...recipe.services, ...extra.split(/[\s,]+/).filter(Boolean)])], [recipe, extra]);
  const enabled = useMemo(() => new Set(services.filter((s) => s.enabled).map((s) => s.id)), [services]);
  const missing = wanted.filter((id) => !enabled.has(id));
  const apisReady = wanted.length > 0 && (missing.length === 0 || enabledNow);
  const links = consoleLinks(projectId);
  const googleDone = Object.values(confirmed).every(Boolean);

  const enable = () =>
    start(async () => {
      setError(undefined);
      const r = await enableApisAction({ connectionId, projectNumber, serviceIds: missing, requestId: requestId.current });
      if (r.ok) setEnabledNow(true);
      else setError(r.error);
    });

  const save = () =>
    start(async () => {
      setError(undefined);
      const r = await saveOAuthClientAction({
        connectionId,
        projectNumber,
        label: label || `${recipe.label} client`,
        recipe: recipeId,
        redirectUris: redirect ? [redirect] : [],
        ...(mode === "json" ? { json } : { clientId, clientSecret }),
      });
      if (r.ok) {
        setSaved(true);
        setJson("");
        setClientSecret("");
      } else setError(r.error);
    });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-[540px]">
        <SheetHeader>
          <div>
            <SheetTitle>Set up OAuth sign-in</SheetTitle>
            <SheetDescription>For an app that needs people to sign in with Google.</SheetDescription>
          </div>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
          <Step n={1} title="What is the app for?" state={wanted.length ? "done" : "todo"}>
            <Select value={recipeId} onValueChange={setRecipeId}>
              <SelectTrigger aria-label="Integration" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RECIPES.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Field label="Other APIs it needs" htmlFor="extra-apis" hint="Service IDs, separated by commas or spaces.">
              <Input id="extra-apis" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="e.g. people.googleapis.com" />
            </Field>
          </Step>

          <Step n={2} title="Turn the APIs on" state={apisReady ? "done" : "todo"}>
            {wanted.length === 0 ? (
              <p className="text-subtle">Add at least one API above.</p>
            ) : (
              <>
                <ul className="flex flex-col gap-1">
                  {wanted.map((id) => (
                    <li key={id} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{id}</span>
                      <Tag tone={enabled.has(id) || enabledNow ? "green" : "amber"}>{enabled.has(id) || enabledNow ? "On" : "Off"}</Tag>
                    </li>
                  ))}
                </ul>
                {missing.length && !enabledNow ? (
                  <Button variant="secondary" size="md" className="self-start" disabled={pending} onClick={enable}>
                    {pending ? "Enabling…" : `Enable ${missing.length} API${missing.length === 1 ? "" : "s"}`}
                  </Button>
                ) : null}
              </>
            )}
          </Step>

          <Step n={3} title="Configure Google Auth Platform" state={googleDone ? "done" : "todo"}>
            <Field label="Your app’s redirect URI" htmlFor="redirect" hint="The URL in your app that receives Google’s response.">
              <Input id="redirect" value={redirect} onChange={(e) => setRedirect(e.target.value)} placeholder="https://yourapp.com/api/auth/callback/google" />
            </Field>
            {redirect ? <CopyField label="Add this as an Authorized redirect URI" value={redirect} /> : null}
            {recipe.scopes.length ? <CopyField label="Typical scopes for this integration" value={recipe.scopes.join(" ")} /> : null}
            <p className="caption-style text-subtle">
              Google doesn’t let us read these settings, so tick each one once you’ve done it. They’re recorded as “confirmed by you”.
            </p>
            <ul className="flex flex-col gap-2">
              {(
                [
                  ["branding", "Branding: app name and support email", links.branding],
                  ["audience", "Audience: who may sign in (Internal or External)", links.audience],
                  ["scopes", "Data access: add the scopes your app requests", links.dataAccess],
                  ["client", "Clients: create a Web application client with the redirect URI", links.clients],
                ] as const
              ).map(([key, text, href]) => (
                <li key={key} className="flex items-start gap-2">
                  <input
                    id={`ok-${key}`}
                    type="checkbox"
                    className="accent-primary mt-1 size-4"
                    checked={confirmed[key]}
                    onChange={(e) => setConfirmed((c) => ({ ...c, [key]: e.target.checked }))}
                  />
                  <label htmlFor={`ok-${key}`} className="min-w-0 flex-1">
                    {text}
                  </label>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand-accent-text inline-flex shrink-0 items-center gap-1 underline underline-offset-2"
                    aria-label={`Open ${text} in Google (new tab)`}
                  >
                    Open <ExternalLink className="size-3" />
                  </a>
                </li>
              ))}
            </ul>
          </Step>

          <Step n={4} title="Save the credentials" state={saved ? "done" : "todo"}>
            {saved ? (
              <p role="status" className="border-(--tag-green-border) bg-(--tag-green-bg) text-(--tag-green-text) rounded-lg border px-3 py-2">
                Credentials saved. Find them under Credentials; the secret is encrypted.
              </p>
            ) : (
              <>
                <Field label="Name" htmlFor="client-name">
                  <Input id="client-name" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={`${recipe.label} client`} />
                </Field>
                <div role="tablist" aria-label="How to add credentials" className="bg-muted flex self-start rounded-lg p-0.5">
                  {(
                    [
                      ["json", "Upload Google’s JSON"],
                      ["manual", "Paste ID and secret"],
                    ] as const
                  ).map(([value, text]) => (
                    <button
                      key={value}
                      role="tab"
                      aria-selected={mode === value}
                      onClick={() => setMode(value)}
                      className={`h-7 rounded-md px-3 text-[13px] font-medium ${mode === value ? "bg-card shadow-control" : "text-subtle"}`}
                    >
                      {text}
                    </button>
                  ))}
                </div>
                {mode === "json" ? (
                  <div className="flex flex-col gap-2">
                    <input
                      type="file"
                      accept="application/json,.json"
                      aria-label="Google client JSON file"
                      onChange={async (e) => setJson((await e.target.files?.[0]?.text()) ?? "")}
                      className="text-[13px]"
                    />
                    <Textarea aria-label="Client JSON" rows={4} value={json} onChange={(e) => setJson(e.target.value)} placeholder="Or paste the JSON here" />
                  </div>
                ) : (
                  <>
                    <Field label="Client ID" htmlFor="cid">
                      <Input id="cid" value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" />
                    </Field>
                    <Field label="Client secret" htmlFor="csecret">
                      <Input id="csecret" type="password" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} autoComplete="off" />
                    </Field>
                  </>
                )}
                <Button
                  variant="primary"
                  size="md"
                  className="self-start"
                  disabled={pending || (mode === "json" ? !json.trim() : !clientId || !clientSecret)}
                  onClick={save}
                >
                  {pending ? "Saving…" : "Save credentials"}
                </Button>
              </>
            )}
          </Step>

          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <SheetFooter>
          <span className="caption-style text-subtle">The destination app’s OAuth redirect ends at that app.</span>
          <Button variant="secondary" size="md" onClick={() => onOpenChange(false)}>
            {saved ? "Done" : "Close"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
