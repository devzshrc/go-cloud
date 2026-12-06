import { Suspense } from "react";
import { loadProject } from "@/server/project-page";
import { listServices } from "@/server/google/discovery";
import { describeError } from "@/server/google/client";
import { PageBody } from "@/components/_common/shell";
import ProjectHeader from "@/components/projects/project-header";
import ApisPanel from "@/components/projects/apis-panel";
import { Skeleton } from "@/components/_ui/skeleton";

export const metadata = { title: "APIs" };

async function Services({ tenantId, number, connectionId }: { tenantId: string; number: string; connectionId: string }) {
  const result = await listServices(tenantId, number).then(
    (services) => ({ services }),
    (error: unknown) => ({ error: describeError(error) }),
  );
  if ("error" in result) {
    return (
      <p role="alert" className="border-(--tag-red-border) bg-(--tag-red-bg) text-(--tag-red-text) rounded-lg border px-3 py-2">
        Couldn’t load APIs: {result.error}
      </p>
    );
  }
  return <ApisPanel services={result.services} connectionId={connectionId} projectNumber={number} />;
}

export default async function ApisPage({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ as?: string }>;
}) {
  const { number } = await params;
  const { as } = await searchParams;
  const { project, actor, connection } = await loadProject(number, as);
  return (
    <>
      <ProjectHeader number={number} name={project.name} projectId={project.project_id} accounts={project.accounts} actorId={actor.id} />
      <PageBody>
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
          <Services tenantId={connection.tenant_id} number={number} connectionId={actor.id} />
        </Suspense>
      </PageBody>
    </>
  );
}
