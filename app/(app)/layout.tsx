import { requireUser } from "@/server/auth";
import { query } from "@/server/db/pool";
import { listProjects } from "@/server/projects";
import Shell from "@/components/_common/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [{ accounts, projects }] = await query<{ accounts: number; projects: number }>(
    `SELECT (SELECT count(*)::int FROM connections WHERE owner_id = $1) AS accounts,
            (SELECT count(DISTINCT pa.project_number)::int FROM project_access pa JOIN connections c ON c.id = pa.connection_id WHERE c.owner_id = $1) AS projects`,
    [user.id],
  );
  const list = await listProjects(user.id);
  return (
    <Shell
      user={{ name: user.name, email: user.email }}
      counts={{ accounts, projects }}
      projects={list.map((p) => ({ number: p.project_number, id: p.project_id, name: p.name }))}
    >
      {children}
    </Shell>
  );
}
