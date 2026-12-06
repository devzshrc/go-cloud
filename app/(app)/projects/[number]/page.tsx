import { Suspense } from "react";
import Link from "next/link";
import { loadProject } from "@/server/project-page";
import { getBilling } from "@/server/google/discovery";
import { listOperations } from "@/server/operations";
import { reconcileRunning } from "@/server/apis";
import { listCredentials } from "@/server/credentials";
import { PageBody } from "@/components/_common/shell";
import ProjectHeader from "@/components/projects/project-header";
import { ActivityList } from "@/components/projects/activity-list";
import Tag from "@/components/_ui/tag";
import Button from "@/components/_ui/button";
import { Skeleton } from "@/components/_ui/skeleton";

export const metadata = { title: "Project" };

async function Billing({ tenantId, number }: { tenantId: string; number: string }) {
  const billing = await getBilling(tenantId, number);
  return billing === null ? <Tag tone="neutral">Unavailable</Tag> : <Tag tone={billing ? "green" : "amber"}>{billing ? "Enabled" : "Not enabled"}</Tag>;
}

export default async function ProjectOverview({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ as?: string }>;
}) {
  const { number } = await params;
  const { as } = await searchParams;
  const { user, project, actor, connection } = await loadProject(number, as);
  await reconcileRunning(await listOperations(user.id, { projectNumber: number, limit: 20 }));
  const [ops, credentials] = await Promise.all([listOperations(user.id, { projectNumber: number, limit: 8 }), listCredentials(user.id, number)]);
  const qs = `?as=${encodeURIComponent(actor.id)}`;
  const live = credentials.filter((c) => c.status !== "revoked");

  return (
    <>
      <ProjectHeader number={number} name={project.name} projectId={project.project_id} accounts={project.accounts} actorId={actor.id} />
      <PageBody className="flex flex-col gap-6">
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="border-border bg-card shadow-card rounded-xl border p-4">
            <p className="caption-style text-subtle">Acting as</p>
            <p className="lead-style mt-1 truncate font-medium">{actor.label || actor.email}</p>
            <p className="caption-style text-subtle mt-1">
              {project.accounts.length} account{project.accounts.length === 1 ? "" : "s"} can reach this project
            </p>
          </div>
          <div className="border-border bg-card shadow-card rounded-xl border p-4">
            <p className="caption-style text-subtle">Billing</p>
            <div className="mt-2">
              <Suspense fallback={<Skeleton className="h-[22px] w-20" />}>
                <Billing tenantId={connection.tenant_id} number={number} />
              </Suspense>
            </div>
          </div>
          <div className="border-border bg-card shadow-card rounded-xl border p-4">
            <p className="caption-style text-subtle">Saved credentials</p>
            <p className="lead-style mt-1 font-medium tabular-nums">{live.length}</p>
            <p className="caption-style text-subtle mt-1">Encrypted in your database</p>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2>Set up an integration</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="border-border bg-card shadow-card flex flex-col gap-3 rounded-xl border p-4">
              <h3 className="font-medium">OAuth sign-in for an app</h3>
              <p className="text-subtle">Enable the right APIs, get the redirect URI and scopes ready, then save the client Google gives you.</p>
              <Button href={`/projects/${number}/credentials${qs}&setup=oauth`} variant="primary" size="md" className="self-start">
                Start OAuth setup
              </Button>
            </div>
            <div className="border-border bg-card shadow-card flex flex-col gap-3 rounded-xl border p-4">
              <h3 className="font-medium">Restricted API key</h3>
              <p className="text-subtle">Choose the APIs and where the key may be used. We create it and keep it encrypted.</p>
              <Button href={`/projects/${number}/credentials${qs}&setup=key`} variant="secondary" size="md" className="self-start">
                Create API key
              </Button>
            </div>
          </div>
          <p className="caption-style text-subtle">
            Need an API turned on first? Go to{" "}
            <Link href={`/projects/${number}/apis${qs}`} className="text-brand-accent-text underline underline-offset-2">
              APIs
            </Link>
            .
          </p>
        </section>

        <section className="flex flex-col gap-3">
          <h2>Recent activity</h2>
          {ops.length ? <ActivityList ops={ops} /> : <p className="text-subtle">Nothing yet for this project.</p>}
        </section>
      </PageBody>
    </>
  );
}
