import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { getProjectSummary, pickActor } from "@/server/projects";
import { getConnection } from "@/server/connections";

/** Shared loader for project pages: the caller's view of the project and the account that will act. */
export async function loadProject(number: string, requestedActor?: string) {
  const user = await requireUser();
  const project = await getProjectSummary(user.id, number);
  if (!project) notFound();
  const actor = pickActor(project, requestedActor);
  const connection = (await getConnection(user.id, actor.id))!;
  return { user, project, actor, connection };
}
