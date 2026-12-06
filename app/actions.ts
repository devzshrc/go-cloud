"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import {
  beginConnect,
  disconnect,
  getConnection,
  refreshAccess,
  renameConnection,
  saveOAuthApp,
} from "@/server/connections";
import { disableApi, enableApis } from "@/server/apis";
import {
  createApiKey,
  forgetCredential,
  retryKeySave,
  revokeKey,
  saveOAuthClient,
  updateKeyRestrictions,
} from "@/server/credentials";
import { authorizeProject } from "@/server/projects";
import { getProject } from "@/server/google/discovery";
import { query } from "@/server/db/pool";
import type { ApplicationRestriction } from "@/server/google/apikeys";
import { describeError } from "@/server/google/client";

export type FormState = { error?: string; ok?: boolean; message?: string } | undefined;

// --- Accounts --------------------------------------------------------------------------------------------

export async function connectAccountAction(reconnectId?: string): Promise<{ error: string } | never> {
  const user = await requireUser();
  let url: string;
  try {
    url = await beginConnect(user.id, reconnectId);
  } catch (error) {
    return { error: describeError(error) };
  }
  redirect(url);
}

export async function refreshAccountAction(id: string): Promise<FormState> {
  const user = await requireUser();
  try {
    const count = await refreshAccess(user.id, id);
    revalidatePath("/", "layout");
    return { ok: true, message: `Found ${count} project${count === 1 ? "" : "s"}.` };
  } catch (error) {
    revalidatePath("/", "layout");
    return { error: describeError(error) };
  }
}

export async function refreshAllAction(): Promise<FormState> {
  const user = await requireUser();
  const rows = await query<{ id: string }>("SELECT id FROM connections WHERE owner_id = $1 AND status = 'active'", [user.id]);
  let failures = 0;
  // Bounded concurrency so a large workspace doesn't fan out into Google quota.
  for (let i = 0; i < rows.length; i += 3) {
    const results = await Promise.allSettled(rows.slice(i, i + 3).map((r) => refreshAccess(user.id, r.id)));
    failures += results.filter((r) => r.status === "rejected").length;
  }
  revalidatePath("/", "layout");
  return failures ? { error: `${failures} account${failures === 1 ? "" : "s"} could not be refreshed.` } : { ok: true };
}

export async function renameAccountAction(id: string, label: string) {
  const user = await requireUser();
  await renameConnection(user.id, id, label);
  revalidatePath("/", "layout");
}

export async function disconnectAccountAction(id: string) {
  const user = await requireUser();
  await disconnect(user.id, id);
  revalidatePath("/", "layout");
}

// --- Settings --------------------------------------------------------------------------------------------

export async function saveOAuthAppAction(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (user.role !== "admin") return { error: "Only an administrator can change the Google OAuth app." };
  const clientId = String(formData.get("clientId") ?? "").trim();
  const clientSecret = String(formData.get("clientSecret") ?? "").trim();
  if (!clientId.endsWith(".apps.googleusercontent.com")) return { error: "That doesn't look like a Google client ID (…apps.googleusercontent.com)." };
  if (!clientSecret) return { error: "Enter the client secret." };
  try {
    await saveOAuthApp(clientId, clientSecret);
  } catch (error) {
    return { error: describeError(error) };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved. Secrets are encrypted in your database." };
}

// --- Project actions -------------------------------------------------------------------------------------

export async function lookupProjectAction(connectionId: string, idOrNumber: string): Promise<FormState> {
  const user = await requireUser();
  try {
    const conn = await getConnection(user.id, connectionId);
    if (!conn) return { error: "Unknown account." };
    const project = await getProject(conn.tenant_id, idOrNumber.trim());
    if (!project) return { error: "Google did not return that project." };
    await query(
      `INSERT INTO project_access (connection_id, project_number, project_id, name, state, parent)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (connection_id, project_number) DO UPDATE SET name = EXCLUDED.name, seen_at = NOW()`,
      [conn.id, project.projectNumber, project.projectId, project.name, project.state, project.parent],
    );
    revalidatePath("/", "layout");
    return { ok: true, message: project.projectNumber };
  } catch (error) {
    return { error: describeError(error) };
  }
}

export async function enableApisAction(input: { connectionId: string; projectNumber: string; serviceIds: string[]; requestId: string }) {
  const user = await requireUser();
  const result = await enableApis({ ownerId: user.id, ...input });
  revalidatePath(`/projects/${input.projectNumber}`, "layout");
  return result;
}

export async function disableApiAction(input: { connectionId: string; projectNumber: string; serviceId: string; requestId: string }) {
  const user = await requireUser();
  const result = await disableApi({ ownerId: user.id, ...input });
  revalidatePath(`/projects/${input.projectNumber}`, "layout");
  return result;
}

type KeyForm = { label: string; services: string[]; application: ApplicationRestriction };

export async function createApiKeyAction(input: KeyForm & { connectionId: string; projectNumber: string; requestId: string }) {
  const user = await requireUser();
  const result = await createApiKey({ ownerId: user.id, ...input });
  revalidatePath(`/projects/${input.projectNumber}`, "layout");
  return result;
}

export async function updateKeyAction(input: KeyForm & { connectionId: string; credentialId: string; projectNumber: string }) {
  const user = await requireUser();
  const result = await updateKeyRestrictions({ ownerId: user.id, ...input });
  revalidatePath(`/projects/${input.projectNumber}`, "layout");
  return result;
}

export async function retryKeySaveAction(connectionId: string, credentialId: string, projectNumber: string) {
  const user = await requireUser();
  const result = await retryKeySave(user.id, connectionId, credentialId);
  revalidatePath(`/projects/${projectNumber}`, "layout");
  return result;
}

export async function revokeKeyAction(connectionId: string, credentialId: string, projectNumber: string) {
  const user = await requireUser();
  const result = await revokeKey(user.id, connectionId, credentialId);
  revalidatePath(`/projects/${projectNumber}`, "layout");
  return result;
}

export async function forgetCredentialAction(credentialId: string, projectNumber: string) {
  const user = await requireUser();
  const result = await forgetCredential(user.id, credentialId);
  revalidatePath(`/projects/${projectNumber}`, "layout");
  return result;
}

export async function saveOAuthClientAction(input: {
  connectionId: string;
  projectNumber: string;
  label: string;
  json?: string;
  clientId?: string;
  clientSecret?: string;
  redirectUris?: string[];
  recipe?: string;
}) {
  const user = await requireUser();
  const { projectId } = await authorizeProject(user.id, input.connectionId, input.projectNumber);
  const result = await saveOAuthClient({ ownerId: user.id, projectId, ...input });
  revalidatePath(`/projects/${input.projectNumber}`, "layout");
  return result;
}
