import "server-only";
import { one, query } from "@/server/db/pool";
import { newId } from "@/server/ids";
import { authorizeProject } from "@/server/projects";
import { describeError, GoogleError } from "@/server/google/client";
import {
  createKey,
  deleteKey,
  getKeyString,
  getOperation as getKeysOperation,
  keyIdFor,
  patchKey,
  type ApplicationRestriction,
} from "@/server/google/apikeys";
import { batchEnable, enabledServiceIds, getServiceOperation } from "@/server/google/discovery";
import { pollUntilDone } from "@/server/google/poll";
import { getOperation as getOwnedOperation, logActivity, startOperation, updateOperation } from "@/server/operations";
import { open, seal } from "@/server/vault/crypto";

export type Credential = {
  id: string;
  owner_id: string;
  project_number: string;
  project_id: string;
  kind: "api_key" | "oauth_client";
  label: string;
  provider_ref: string | null;
  metadata: Record<string, unknown>;
  status: "active" | "save_pending" | "revoked";
  created_at: Date;
  revoked_at: Date | null;
};

const PUBLIC_COLUMNS = "id, owner_id, project_number, project_id, kind, label, provider_ref, metadata, status, created_at, revoked_at";

export function listCredentials(ownerId: string, projectNumber: string) {
  return query<Credential>(
    `SELECT ${PUBLIC_COLUMNS} FROM credentials WHERE owner_id = $1 AND project_number = $2 ORDER BY created_at DESC`,
    [ownerId, projectNumber],
  );
}

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

type KeyInput = { label: string; services: string[]; application: ApplicationRestriction };

function validateKeyInput(input: KeyInput): string | null {
  if (!input.label.trim()) return "Give the key a name.";
  if (!input.services.length) return "Restrict the key to at least one API.";
  if (input.application.type !== "none" && !input.application.values.length) {
    return input.application.type === "referrers" ? "Add at least one allowed website." : "Add at least one allowed IP address.";
  }
  return null;
}

export async function createApiKey(input: KeyInput & {
  ownerId: string;
  connectionId: string;
  projectNumber: string;
  requestId: string;
}): Promise<Result<{ operationId: string; pending?: boolean; credentialId?: string }>> {
  const invalid = validateKeyInput(input);
  if (invalid) return { ok: false, error: invalid };
  try {
    const { connection, projectId } = await authorizeProject(input.ownerId, input.connectionId, input.projectNumber);
    const keyId = keyIdFor(input.requestId);
    const { op, created } = await startOperation({
      ownerId: input.ownerId,
      connectionId: input.connectionId,
      projectNumber: input.projectNumber,
      kind: "key.create",
      summary: `Create API key “${input.label.trim()}” on ${projectId}`,
      requestId: input.requestId,
      input: { keyId, label: input.label.trim(), services: input.services, application: input.application, projectId },
    });
    if (!created) return { ok: true, operationId: op.id, pending: op.status === "running" };

    try {
      // Enable what the key needs: the API Keys API itself plus every API the key will be restricted to.
      const need = ["apikeys.googleapis.com", ...input.services];
      const have = await enabledServiceIds(connection.tenant_id, input.projectNumber);
      const missing = need.filter((id) => !have.has(id));
      for (let i = 0; i < missing.length; i += 20) {
        const started = await batchEnable(connection.tenant_id, input.projectNumber, missing.slice(i, i + 20));
        const done = started.done
          ? started
          : started.name
            ? await pollUntilDone(() => getServiceOperation(connection.tenant_id, started.name!), 40_000)
            : null;
        if (!done) throw new Error("Google is still enabling the required APIs. Try again in a minute.");
        if (done.error) throw new Error(done.error.message ?? "Could not enable the required APIs.");
      }

      let operationName: string | null = null;
      try {
        const started = await createKey(connection.tenant_id, input.projectNumber, { ...input, keyId, displayName: input.label.trim() });
        operationName = started.name ?? null;
      } catch (error) {
        // An ambiguous earlier failure may have created the key already; the stable ID makes that recoverable.
        if (!(error instanceof GoogleError && (error.status === 409 || error.reason === "ALREADY_EXISTS"))) throw error;
      }
      if (operationName) {
        await updateOperation(op.id, { googleOperation: operationName });
        const done = await pollUntilDone(() => getKeysOperation(connection.tenant_id, operationName!));
        if (!done) return { ok: true, operationId: op.id, pending: true };
        if (done.error) throw new Error(done.error.message ?? "Google rejected the key.");
      }
      const credentialId = await finalizeKeyCreate(op.id);
      return { ok: true, operationId: op.id, credentialId };
    } catch (error) {
      const message = describeError(error);
      await updateOperation(op.id, { status: "failed", error: message });
      return { ok: false, error: message };
    }
  } catch (error) {
    return { ok: false, error: describeError(error) };
  }
}

/**
 * Called once Google confirms the key exists. Records the key first, then fetches and seals its value, so a failed
 * save leaves a visible "Save pending" row that can be retried against the same Google resource.
 */
export async function finalizeKeyCreate(operationId: string): Promise<string | undefined> {
  const op = await one<{
    id: string;
    owner_id: string;
    connection_id: string;
    project_number: string;
    input: { keyId: string; label: string; services: string[]; application: ApplicationRestriction; projectId: string };
  }>("SELECT id, owner_id, connection_id, project_number, input FROM operations WHERE id = $1", [operationId]);
  if (!op) return;
  const { connection } = await authorizeProject(op.owner_id, op.connection_id, op.project_number);
  const ref = `projects/${op.project_number}/locations/global/keys/${op.input.keyId}`;

  let row = await one<{ id: string; status: string }>("SELECT id, status FROM credentials WHERE owner_id = $1 AND provider_ref = $2", [op.owner_id, ref]);
  if (!row) {
    row = await one<{ id: string; status: string }>(
      `INSERT INTO credentials (id, owner_id, project_number, project_id, kind, label, provider_ref, metadata, status)
       VALUES ($1,$2,$3,$4,'api_key',$5,$6,$7,'save_pending') RETURNING id, status`,
      [
        newId("crd"),
        op.owner_id,
        op.project_number,
        op.input.projectId,
        op.input.label,
        ref,
        JSON.stringify({ services: op.input.services, application: op.input.application }),
      ],
    );
  }
  if (row!.status === "active") {
    await updateOperation(op.id, { status: "succeeded", result: { credentialId: row!.id } });
    return row!.id;
  }
  try {
    const keyString = await getKeyString(connection.tenant_id, ref);
    await saveSecret(row!.id, { ownerId: op.owner_id, projectNumber: op.project_number }, keyString);
    await updateOperation(op.id, { status: "succeeded", result: { credentialId: row!.id } });
  } catch (error) {
    await updateOperation(op.id, {
      status: "needs_attention",
      error: `Key created in Google, but saving it here failed: ${describeError(error)}`,
      result: { credentialId: row!.id },
    });
  }
  return row!.id;
}

async function saveSecret(credentialId: string, b: { ownerId: string; projectNumber: string }, secret: string) {
  const sealed = seal(secret, { ownerId: b.ownerId, projectNumber: b.projectNumber, credentialId });
  await query("UPDATE credentials SET ciphertext = $2, status = 'active' WHERE id = $1", [credentialId, sealed]);
}

export async function retryKeySave(ownerId: string, connectionId: string, credentialId: string): Promise<Result> {
  try {
    const cred = await one<Credential>(`SELECT ${PUBLIC_COLUMNS} FROM credentials WHERE id = $1 AND owner_id = $2`, [credentialId, ownerId]);
    if (!cred?.provider_ref) return { ok: false, error: "Credential not found." };
    const { connection } = await authorizeProject(ownerId, connectionId, cred.project_number);
    await saveSecret(cred.id, { ownerId, projectNumber: cred.project_number }, await getKeyString(connection.tenant_id, cred.provider_ref));
    await logActivity({ ownerId, connectionId, projectNumber: cred.project_number, kind: "key.save", summary: `Saved API key “${cred.label}”`, status: "succeeded" });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: describeError(error) };
  }
}

export async function updateKeyRestrictions(input: KeyInput & {
  ownerId: string;
  connectionId: string;
  credentialId: string;
}): Promise<Result> {
  const invalid = validateKeyInput(input);
  if (invalid) return { ok: false, error: invalid };
  try {
    const cred = await one<Credential>(`SELECT ${PUBLIC_COLUMNS} FROM credentials WHERE id = $1 AND owner_id = $2`, [input.credentialId, input.ownerId]);
    if (!cred?.provider_ref || cred.status === "revoked") return { ok: false, error: "Credential not found." };
    const { connection } = await authorizeProject(input.ownerId, input.connectionId, cred.project_number);
    const started = await patchKey(connection.tenant_id, cred.provider_ref, input);
    if (started.name) {
      const done = await pollUntilDone(() => getKeysOperation(connection.tenant_id, started.name!));
      if (!done) return { ok: false, error: "Google is still applying the change. Check back shortly." };
      if (done.error) return { ok: false, error: done.error.message ?? "Google rejected the change." };
    }
    await query("UPDATE credentials SET label = $2, metadata = $3 WHERE id = $1", [
      cred.id,
      input.label.trim(),
      JSON.stringify({ services: input.services, application: input.application }),
    ]);
    await logActivity({ ownerId: input.ownerId, connectionId: input.connectionId, projectNumber: cred.project_number, kind: "key.update", summary: `Updated restrictions on “${input.label.trim()}”`, status: "succeeded" });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: describeError(error) };
  }
}

/** Deletes the key in Google and wipes the local secret. */
export async function revokeKey(ownerId: string, connectionId: string, credentialId: string): Promise<Result> {
  try {
    const cred = await one<Credential>(`SELECT ${PUBLIC_COLUMNS} FROM credentials WHERE id = $1 AND owner_id = $2 AND kind = 'api_key'`, [credentialId, ownerId]);
    if (!cred?.provider_ref) return { ok: false, error: "Credential not found." };
    const { connection } = await authorizeProject(ownerId, connectionId, cred.project_number);
    try {
      await deleteKey(connection.tenant_id, cred.provider_ref);
    } catch (error) {
      if (!(error instanceof GoogleError && error.status === 404)) throw error;
    }
    await query("UPDATE credentials SET status = 'revoked', ciphertext = NULL, revoked_at = NOW() WHERE id = $1", [cred.id]);
    await logActivity({ ownerId, connectionId, projectNumber: cred.project_number, kind: "key.revoke", summary: `Deleted API key “${cred.label}” in Google`, status: "succeeded" });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: describeError(error) };
  }
}

/** Removes only the dashboard's copy. The key, if any, stays live in Google. */
export async function forgetCredential(ownerId: string, credentialId: string): Promise<Result> {
  const cred = await one<Credential>(`SELECT ${PUBLIC_COLUMNS} FROM credentials WHERE id = $1 AND owner_id = $2`, [credentialId, ownerId]);
  if (!cred) return { ok: false, error: "Credential not found." };
  await query("DELETE FROM credentials WHERE id = $1", [cred.id]);
  await logActivity({ ownerId, projectNumber: cred.project_number, kind: "credential.forget", summary: `Removed “${cred.label}” from the dashboard (not deleted in Google)`, status: "succeeded" });
  return { ok: true };
}

/** Accepts the Google "Download JSON" file or pasted values. */
export function parseOAuthClient(input: { json?: string; clientId?: string; clientSecret?: string }) {
  if (input.json?.trim()) {
    const parsed = JSON.parse(input.json) as { web?: Record<string, unknown>; installed?: Record<string, unknown> };
    const body = parsed.web ?? parsed.installed;
    if (!body || typeof body.client_id !== "string" || typeof body.client_secret !== "string") {
      throw new Error("That JSON is not a Google OAuth client file.");
    }
    return {
      clientId: body.client_id,
      clientSecret: body.client_secret,
      redirectUris: Array.isArray(body.redirect_uris) ? (body.redirect_uris as string[]) : [],
      type: parsed.web ? "web" : "installed",
    };
  }
  if (!input.clientId?.trim() || !input.clientSecret?.trim()) throw new Error("Enter the client ID and client secret.");
  return { clientId: input.clientId.trim(), clientSecret: input.clientSecret.trim(), redirectUris: [] as string[], type: "web" };
}

export async function saveOAuthClient(input: {
  ownerId: string;
  projectNumber: string;
  projectId: string;
  label: string;
  json?: string;
  clientId?: string;
  clientSecret?: string;
  redirectUris?: string[];
  recipe?: string;
}): Promise<Result<{ credentialId: string }>> {
  try {
    if (!input.label.trim()) return { ok: false, error: "Give the client a name." };
    const parsed = parseOAuthClient(input);
    const id = newId("crd");
    const sealed = seal(parsed.clientSecret, { ownerId: input.ownerId, projectNumber: input.projectNumber, credentialId: id });
    await query(
      `INSERT INTO credentials (id, owner_id, project_number, project_id, kind, label, metadata, ciphertext, status)
       VALUES ($1,$2,$3,$4,'oauth_client',$5,$6,$7,'active')`,
      [
        id,
        input.ownerId,
        input.projectNumber,
        input.projectId,
        input.label.trim(),
        JSON.stringify({
          clientId: parsed.clientId,
          redirectUris: parsed.redirectUris.length ? parsed.redirectUris : (input.redirectUris ?? []),
          recipe: input.recipe ?? null,
          confirmedByUser: true,
        }),
        sealed,
      ],
    );
    await logActivity({ ownerId: input.ownerId, projectNumber: input.projectNumber, kind: "oauth_client.save", summary: `Saved OAuth client “${input.label.trim()}”`, status: "succeeded" });
    return { ok: true, credentialId: id };
  } catch (error) {
    return { ok: false, error: describeError(error) };
  }
}

const revealAttempts = new Map<string, number[]>();

/** Reveal: the caller has already passed the recent-sign-in check. Rate limited; logs the event without the value. */
export async function revealCredential(ownerId: string, credentialId: string): Promise<Result<{ value: string }>> {
  const now = Date.now();
  const recent = (revealAttempts.get(ownerId) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 8) return { ok: false, error: "Too many reveal attempts. Wait a minute." };
  revealAttempts.set(ownerId, [...recent, now]);

  const row = await one<Credential & { ciphertext: string | null }>("SELECT * FROM credentials WHERE id = $1 AND owner_id = $2", [credentialId, ownerId]);
  if (!row?.ciphertext || row.status !== "active") return { ok: false, error: "No saved value for this credential." };
  try {
    const value = open(row.ciphertext, { ownerId, projectNumber: row.project_number, credentialId });
    await logActivity({ ownerId, projectNumber: row.project_number, kind: "secret.reveal", summary: `Revealed “${row.label}”`, status: "succeeded" });
    return { ok: true, value };
  } catch {
    return { ok: false, error: "Could not decrypt this credential." };
  }
}

export { getOwnedOperation };
