import "server-only";
import { corsair } from "@/server/corsair";
import { env } from "@/server/env";

export class GoogleError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly reason?: string,
  ) {
    super(message);
  }
}

/** Typed Corsair client for one connection's active tenant. */
export function gcp(tenantId: string) {
  return corsair.withTenant(tenantId).googlecloud;
}

/** Turns an SDK or REST failure into a message the UI can show. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "Unexpected error";
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const inflight = new Map<string, Promise<string>>();

/**
 * A usable access token for direct REST calls the published plugin does not wrap (API Keys V2, UserInfo).
 * Reads and refreshes through the same encrypted Corsair key store the plugin uses.
 */
export function accessToken(tenantId: string): Promise<string> {
  const existing = inflight.get(tenantId);
  if (existing) return existing;
  const run = (async () => {
    const keys = gcp(tenantId).keys;
    const [token, expiresAt, refresh] = await Promise.all([
      keys.get_access_token(),
      keys.get_expires_at(),
      keys.get_refresh_token(),
    ]);
    const now = Math.floor(Date.now() / 1000);
    if (token && expiresAt && Number(expiresAt) > now + 60) return token;
    if (!refresh) throw new GoogleError("This Google account needs to be reconnected.", 401, "no_refresh_token");

    const creds = await keys.get_integration_credentials();
    if (!creds.client_id || !creds.client_secret) {
      throw new GoogleError("The dashboard's Google OAuth app is not configured. Open Settings.", 500, "no_client");
    }
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refresh,
        client_id: creds.client_id,
        client_secret: creds.client_secret,
      }),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };
    if (!res.ok || !body.access_token) {
      const revoked = body.error === "invalid_grant";
      throw new GoogleError(
        revoked ? "Google access was revoked or expired. Reconnect this account." : (body.error_description ?? "Token refresh failed"),
        res.status,
        revoked ? "revoked" : body.error,
      );
    }
    await keys.set_access_token(body.access_token);
    await keys.set_expires_at(String(now + (body.expires_in ?? 3600)));
    return body.access_token;
  })().finally(() => inflight.delete(tenantId));
  inflight.set(tenantId, run);
  return run;
}

type RestInit = { method?: string; body?: unknown; query?: Record<string, string | undefined> };

/** Authenticated JSON call to a Google REST endpoint with the account's token. */
export async function googleRest<T>(tenantId: string, url: string, init: RestInit = {}): Promise<T> {
  const token = await accessToken(tenantId);
  const target = new URL(url);
  for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) target.searchParams.set(k, v);
  const res = await fetch(target, {
    method: init.method ?? "GET",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...(env.quotaProject ? { "x-goog-user-project": env.quotaProject } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const text = await res.text();
  const json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) {
    const err = (json.error ?? {}) as { message?: string; status?: string };
    throw new GoogleError(err.message ?? `Google returned ${res.status}`, res.status, err.status);
  }
  return json as T;
}

export type GoogleOperation = {
  name?: string;
  done?: boolean | null;
  error?: { code?: number | null; message?: string | null } | null;
  response?: Record<string, unknown> | null;
};
