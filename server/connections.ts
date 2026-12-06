import "server-only";
import { corsair, ensureIntegration } from "@/server/corsair";
import { one, pool, query } from "@/server/db/pool";
import { newId, sha256 } from "@/server/ids";
import { describeError, gcp, GoogleError } from "@/server/google/client";
import { fetchIdentity, searchProjects } from "@/server/google/discovery";
import { logActivity } from "@/server/operations";
import { env } from "@/server/env";
import { checkOAuthClient, type OAuthCheck } from "@/server/google/oauth-check";

const ATTEMPT_TTL_MS = 15 * 60_000;

export type Connection = {
  id: string;
  owner_id: string;
  google_sub: string;
  email: string;
  label: string | null;
  status: "active" | "needs_reconnect";
  tenant_id: string;
  last_discovery_at: Date | null;
  last_error: string | null;
  created_at: Date;
  project_count?: number;
};

/**
 * One Google client can serve sign-in and account connection. When GOOGLE_CLIENT_ID/SECRET are set, the environment
 * is the source of truth: Corsair's stored integration credentials are replaced if they differ.
 */
async function syncFromEnv() {
  const envId = process.env.GOOGLE_CLIENT_ID?.trim();
  const envSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!envId || !envSecret) return;
  const [storedId, storedSecret] = await Promise.all([
    corsair.keys.googlecloud.get_client_id(),
    corsair.keys.googlecloud.get_client_secret(),
  ]);
  if (storedId !== envId || storedSecret !== envSecret) await storeOAuthApp(envId, envSecret);
}

export async function oauthAppConfigured(): Promise<boolean> {
  await ensureIntegration();
  await syncFromEnv();
  const [id, secret] = await Promise.all([
    corsair.keys.googlecloud.get_client_id(),
    corsair.keys.googlecloud.get_client_secret(),
  ]);
  return Boolean(id && secret);
}

async function storeOAuthApp(clientId: string, clientSecret: string) {
  await corsair.keys.googlecloud.set_client_id(clientId);
  await corsair.keys.googlecloud.set_client_secret(clientSecret);
  await corsair.keys.googlecloud.set_redirect_url?.(env.callbackUrl);
}

/** Saves the client after Google confirms it recognises the ID and secret. Throws a readable message otherwise. */
export async function saveOAuthApp(clientId: string, clientSecret: string) {
  await ensureIntegration();
  const check = await checkOAuthClient(clientId.trim(), clientSecret.trim(), [], { fresh: true });
  const blocking = check.issues.find((i) => i.code !== "redirect_uri_mismatch");
  if (blocking) throw new Error(blocking.message);
  await storeOAuthApp(clientId.trim(), clientSecret.trim());
}

export async function oauthAppClientId(): Promise<string | null> {
  await ensureIntegration();
  return (await corsair.keys.googlecloud.get_client_id()) ?? null;
}

/** Live status of the stored client against Google, including the connect redirect URI. */
export async function oauthAppStatus(): Promise<OAuthCheck | null> {
  if (!(await oauthAppConfigured())) return null;
  const [id, secret] = await Promise.all([corsair.keys.googlecloud.get_client_id(), corsair.keys.googlecloud.get_client_secret()]);
  return checkOAuthClient(id!, secret!, [env.callbackUrl]);
}

export function listConnections(ownerId: string) {
  return query<Connection>(
    `SELECT c.*, (SELECT count(*)::int FROM project_access pa WHERE pa.connection_id = c.id) AS project_count
     FROM connections c WHERE c.owner_id = $1 ORDER BY c.created_at`,
    [ownerId],
  );
}

export function getConnection(ownerId: string, id: string) {
  return one<Connection>("SELECT * FROM connections WHERE id = $1 AND owner_id = $2", [id, ownerId]);
}

/** Starts a connect or reconnect. A fresh tenant per attempt keeps an existing grant safe until identity is verified. */
export async function beginConnect(ownerId: string, reconnectId?: string): Promise<string> {
  if (!(await oauthAppConfigured())) throw new Error("Add the dashboard's Google OAuth app in Settings first.");
  const status = await oauthAppStatus();
  if (status && !status.ok) throw new Error(`${status.issues[0].message} (Settings shows the details.)`);
  if (reconnectId && !(await getConnection(ownerId, reconnectId))) throw new Error("Unknown account.");

  const tenantId = newId("t");
  const link = await corsair.manage.connect.createLink({ plugin: "googlecloud", tenantId });
  const state = new URL(link.connectUrl).searchParams.get("state");
  if (!state) throw new Error("Corsair returned a connect link without state.");

  await query(
    `INSERT INTO connection_attempts (id, owner_id, connection_id, tenant_id, state_hash, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [newId("att"), ownerId, reconnectId ?? null, tenantId, sha256(state), new Date(Date.now() + ATTEMPT_TTL_MS)],
  );
  return link.connectUrl;
}

/** Used by /connect: confirms the state belongs to this signed-in user, then returns Google's authorize URL. */
export async function resolveConnect(ownerId: string, state: string): Promise<string | null> {
  const attempt = await one(
    `SELECT id FROM connection_attempts
     WHERE state_hash = $1 AND owner_id = $2 AND claimed_at IS NULL AND expires_at > NOW()`,
    [sha256(state), ownerId],
  );
  if (!attempt) return null;
  const { oauthUrl } = await corsair.manage.connect.resolve(state);
  return oauthUrl;
}

export type CompleteResult =
  | { ok: true; connectionId: string; email: string }
  | { ok: false; reason: "expired" | "wrong_account" | "no_refresh" | "unverified" | "failed"; message: string };

async function discardTenant(tenantId: string) {
  // Local deletion only: revoking at Google could invalidate other grants for the same user and OAuth app.
  await corsair.manage.disconnect({ plugin: "googlecloud", tenantId }).catch(() => undefined);
}

export async function completeConnect(ownerId: string, code: string, state: string): Promise<CompleteResult> {
  const attempt = await one<{ id: string; connection_id: string | null; tenant_id: string }>(
    `UPDATE connection_attempts SET claimed_at = NOW()
     WHERE state_hash = $1 AND owner_id = $2 AND claimed_at IS NULL AND expires_at > NOW()
     RETURNING id, connection_id, tenant_id`,
    [sha256(state), ownerId],
  );
  if (!attempt) return { ok: false, reason: "expired", message: "This connect link expired or was already used. Start again." };

  try {
    await corsair.manage.connect.oauthCallback({ code, state });
    const keys = gcp(attempt.tenant_id).keys;
    if (!(await keys.get_refresh_token())) {
      await discardTenant(attempt.tenant_id);
      return {
        ok: false,
        reason: "no_refresh",
        message: "Google did not return offline access. Remove the app from your Google account's connected apps and try again.",
      };
    }
    const identity = await fetchIdentity(attempt.tenant_id);
    if (!identity.emailVerified) {
      await discardTenant(attempt.tenant_id);
      return { ok: false, reason: "unverified", message: "That Google account's email is not verified." };
    }

    const existing = attempt.connection_id
      ? await getConnection(ownerId, attempt.connection_id)
      : await one<Connection>("SELECT * FROM connections WHERE owner_id = $1 AND google_sub = $2", [ownerId, identity.sub]);

    if (existing && existing.google_sub !== identity.sub) {
      await discardTenant(attempt.tenant_id);
      await logActivity({
        ownerId,
        connectionId: existing.id,
        kind: "connection.reconnect",
        summary: `Reconnect rejected: signed in as ${identity.email}, expected ${existing.email}`,
        status: "failed",
      });
      return {
        ok: false,
        reason: "wrong_account",
        message: `You signed in as ${identity.email}, but this connection is ${existing.email}. The existing connection was kept. Choose ${existing.email} when Google asks.`,
      };
    }

    let connectionId: string;
    if (existing) {
      // Swap to the new grant, then discard the one it replaces.
      await query(
        `UPDATE connections SET tenant_id = $1, email = $2, status = 'active', last_error = NULL WHERE id = $3`,
        [attempt.tenant_id, identity.email, existing.id],
      );
      connectionId = existing.id;
      if (existing.tenant_id !== attempt.tenant_id) await discardTenant(existing.tenant_id);
    } else {
      connectionId = newId("con");
      await query(
        `INSERT INTO connections (id, owner_id, google_sub, email, tenant_id) VALUES ($1,$2,$3,$4,$5)`,
        [connectionId, ownerId, identity.sub, identity.email, attempt.tenant_id],
      );
    }

    await logActivity({
      ownerId,
      connectionId,
      kind: existing ? "connection.reconnect" : "connection.connect",
      summary: `${existing ? "Reconnected" : "Connected"} ${identity.email}`,
      status: "succeeded",
    });
    await refreshAccess(ownerId, connectionId).catch(() => undefined);
    return { ok: true, connectionId, email: identity.email };
  } catch (error) {
    await discardTenant(attempt.tenant_id);
    return { ok: false, reason: "failed", message: describeError(error) };
  }
}

/** Re-runs project discovery for one account and replaces its access index only after a full pass. */
export async function refreshAccess(ownerId: string, connectionId: string) {
  const conn = await getConnection(ownerId, connectionId);
  if (!conn) throw new Error("Unknown account.");
  try {
    const projects = await searchProjects(conn.tenant_id);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM project_access WHERE connection_id = $1", [conn.id]);
      for (const p of projects) {
        await client.query(
          `INSERT INTO project_access (connection_id, project_number, project_id, name, state, parent)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [conn.id, p.projectNumber, p.projectId, p.name, p.state, p.parent],
        );
      }
      await client.query(
        "UPDATE connections SET last_discovery_at = NOW(), last_error = NULL, status = 'active' WHERE id = $1",
        [conn.id],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return projects.length;
  } catch (error) {
    const revoked = error instanceof GoogleError && error.reason === "revoked";
    await query("UPDATE connections SET last_error = $2, status = $3 WHERE id = $1", [
      conn.id,
      describeError(error),
      revoked ? "needs_reconnect" : conn.status,
    ]);
    throw error;
  }
}

export async function renameConnection(ownerId: string, id: string, label: string) {
  await query("UPDATE connections SET label = $3 WHERE id = $1 AND owner_id = $2", [id, ownerId, label.trim() || null]);
}

export async function disconnect(ownerId: string, id: string) {
  const conn = await getConnection(ownerId, id);
  if (!conn) return;
  await discardTenant(conn.tenant_id);
  await query("DELETE FROM connections WHERE id = $1 AND owner_id = $2", [id, ownerId]);
  await logActivity({ ownerId, kind: "connection.disconnect", summary: `Disconnected ${conn.email}`, status: "succeeded" });
}
