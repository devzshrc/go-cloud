import { Check, KeyRound } from "lucide-react";

/** Decorative product shot: shows the whole job (account → project → API → key) before anyone signs in. */
export default function SignInPreview() {
  const apis = [
    { name: "Maps JavaScript API", on: true },
    { name: "Places API (New)", on: true },
    { name: "Gemini API", on: false },
  ];
  return (
    <div aria-hidden className="relative w-full max-w-[520px] select-none">
            <div className="bg-card shadow-card overflow-hidden">
        <div className="border-border bg-muted flex items-center gap-1.5 border-b px-3 py-2.5">
          <span className="bg-line-strong size-2.5" />
          <span className="bg-line-strong size-2.5" />
          <span className="bg-line-strong size-2.5" />
          <span className="text-faint ml-3 font-mono text-[12px]">acme-maps-prod · 482910337</span>
        </div>
        <div className="flex flex-col gap-4 p-4">
          <div className="flex items-center gap-2">
            <span className="bg-foreground text-white grid size-6 place-items-center rounded-full text-[12px] font-bold">A</span>
            <span className="text-[13px] font-medium">ana@acme.dev</span>
            <span className="text-faint text-[12px]">+ 3 more accounts</span>
          </div>
          <ul className="border-border divide-border divide-y border">
            {apis.map((a) => (
              <li key={a.name} className="flex items-center gap-3 px-3 py-2.5">
                <span className="flex-1 text-[13px]">{a.name}</span>
                <span
                  className={`inline-flex h-5 w-9 items-center p-0.5 ${a.on ? "bg-brand-accent justify-end" : "bg-track justify-start"}`}
                >
                  <span className="bg-card size-4" />
                </span>
              </li>
            ))}
          </ul>
          <div className="bg-foreground text-background p-3 font-mono text-[12px] leading-relaxed">
            <div className="text-background/50 mb-1.5 flex items-center gap-1.5 font-sans text-[12px]">
              <KeyRound className="size-3" /> Restricted key · HTTP referrers only
            </div>
            <div>
              <span className="text-background/60">GOOGLE_MAPS_KEY=</span>AIzaSy••••••••••••••Qx4
            </div>
          </div>
          <div className="text-success flex items-center gap-1.5 text-[12px]">
            <Check className="size-3.5" /> Saved, encrypted in your database
          </div>
        </div>
      </div>
    </div>
  );
}
