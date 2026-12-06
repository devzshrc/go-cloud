import Link from "next/link";
import Tag from "@/components/_ui/tag";
import type { Operation } from "@/server/operations";

const TONE = { succeeded: "green", failed: "red", running: "blue", queued: "neutral", needs_attention: "amber" } as const;
const LABEL = { succeeded: "Done", failed: "Failed", running: "In progress", queued: "Queued", needs_attention: "Needs attention" } as const;

export function ActivityList({ ops, showProject }: { ops: Operation[]; showProject?: boolean }) {
  return (
    <ul className="border-border bg-card shadow-card rounded-xl border">
      {ops.map((op) => (
        <li key={op.id} className="border-border flex flex-col gap-1 border-b px-4 py-3 last:border-b-0">
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone={TONE[op.status]}>{LABEL[op.status]}</Tag>
            <span className="lead-style min-w-0 flex-1 font-medium">{op.summary}</span>
            <time dateTime={new Date(op.created_at).toISOString()} className="caption-style text-subtle tabular-nums">
              {new Date(op.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
            </time>
          </div>
          <p className="caption-style text-subtle">
            {op.account_email ? `Acting as ${op.account_email}` : "Dashboard"}
            {showProject && op.project_number ? (
              <>
                {" · "}
                <Link href={`/projects/${op.project_number}`} className="hover:text-foreground underline underline-offset-2">
                  Project {op.project_number}
                </Link>
              </>
            ) : null}
          </p>
          {op.error ? <p className="caption-style text-destructive">{op.error}</p> : null}
          {op.status === "running" ? (
            <p className="caption-style text-subtle">Google is still working on this. Reload to check again.</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
