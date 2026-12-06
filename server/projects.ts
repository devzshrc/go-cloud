import "server-only";
import { one, query } from "@/server/db/pool";
import { getConnection, type Connection } from "@/server/connections";

export type ProjectSummary = {
  project_number: string;
  project_id: string;
  name: string;
  accounts: { id: string; email: string; label: string | null; status: string }[];
};

/** Each project once per project number, with every connected account that can reach it. */
export function listProjects(ownerId: string) {
  return query<ProjectSummary>(
    `SELECT pa.project_number,
            min(pa.project_id) AS project_id,
            min(pa.name) AS name,
            json_agg(json_build_object('id', c.id, 'email', c.email, 'label', c.label, 'status', c.status) ORDER BY c.created_at) AS accounts
     FROM project_access pa JOIN connections c ON c.id = pa.connection_id
     WHERE c.owner_id = $1
     GROUP BY pa.project_number
     ORDER BY lower(min(pa.name))`,
    [ownerId],
  );
}

export async function getProjectSummary(ownerId: string, projectNumber: string) {
  const rows = await query<ProjectSummary>(
    `SELECT pa.project_number, min(pa.project_id) AS project_id, min(pa.name) AS name,
            json_agg(json_build_object('id', c.id, 'email', c.email, 'label', c.label, 'status', c.status) ORDER BY c.created_at) AS accounts
     FROM project_access pa JOIN connections c ON c.id = pa.connection_id
     WHERE c.owner_id = $1 AND pa.project_number = $2 GROUP BY pa.project_number`,
    [ownerId, projectNumber],
  );
  return rows[0] ?? null;
}

/**
 * Picks the acting account for a project: the requested one if it can reach the project, else the first that can.
 * The returned connection ID is passed to every action so a second tab can never change who acts.
 */
export function pickActor(project: ProjectSummary, requested?: string) {
  return project.accounts.find((a) => a.id === requested) ?? project.accounts.find((a) => a.status === "active") ?? project.accounts[0];
}

/** Server-side authorization for a project write: the connection is the caller's and can reach the project. */
export async function authorizeProject(
  ownerId: string,
  connectionId: string,
  projectNumber: string,
): Promise<{ connection: Connection; projectId: string }> {
  const connection = await getConnection(ownerId, connectionId);
  if (!connection) throw new Error("That Google account is not connected.");
  if (connection.status !== "active") throw new Error(`Reconnect ${connection.email} before making changes.`);
  const access = await one<{ project_id: string }>(
    "SELECT project_id FROM project_access WHERE connection_id = $1 AND project_number = $2",
    [connectionId, projectNumber],
  );
  if (!access) throw new Error(`${connection.email} has no known access to this project. Refresh the account and try again.`);
  return { connection, projectId: access.project_id };
}
