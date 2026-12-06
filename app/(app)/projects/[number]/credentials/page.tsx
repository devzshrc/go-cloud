import { loadProject } from "@/server/project-page";
import { listCredentials } from "@/server/credentials";
import { listServices, type ServiceRow } from "@/server/google/discovery";
import { describeError } from "@/server/google/client";
import { listOperations } from "@/server/operations";
import { reconcileRunning } from "@/server/apis";
import { PageBody } from "@/components/_common/shell";
import ProjectHeader from "@/components/projects/project-header";
import CredentialsView from "@/components/credentials/credentials-view";

export const metadata = { title: "Credentials" };

export default async function CredentialsPage({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ as?: string; setup?: string }>;
}) {
  const { number } = await params;
  const { as, setup } = await searchParams;
  const { user, project, actor, connection } = await loadProject(number, as);

  // Resume anything still running (for example a key whose creation outlived the request).
  await reconcileRunning(await listOperations(user.id, { projectNumber: number, limit: 20 }));

  let services: ServiceRow[] = [];
  let servicesError: string | undefined;
  try {
    services = await listServices(connection.tenant_id, number);
  } catch (error) {
    servicesError = describeError(error);
  }
  const credentials = await listCredentials(user.id, number);

  return (
    <>
      <ProjectHeader number={number} name={project.name} projectId={project.project_id} accounts={project.accounts} actorId={actor.id} />
      <PageBody>
        <CredentialsView
          credentials={credentials.map((c) => ({
            id: c.id,
            kind: c.kind,
            label: c.label,
            status: c.status,
            created_at: new Date(c.created_at).toISOString(),
            metadata: c.metadata,
          }))}
          services={services}
          servicesError={servicesError}
          connectionId={actor.id}
          projectNumber={number}
          projectId={project.project_id}
          initialSetup={setup === "key" || setup === "oauth" ? setup : undefined}
        />
      </PageBody>
    </>
  );
}
