import "server-only";
import { googleRest, type GoogleOperation } from "./client";

// Google API Keys V2. The published Corsair plugin does not wrap this API, so it is called with the
// tenant's Corsair-managed token. https://docs.cloud.google.com/api-keys/docs/reference/rest
const BASE = "https://apikeys.googleapis.com/v2";

export type ApplicationRestriction =
  | { type: "none" }
  | { type: "referrers"; values: string[] }
  | { type: "ips"; values: string[] };

export type CreateKeyInput = {
  keyId: string;
  displayName: string;
  services: string[];
  application: ApplicationRestriction;
};

export type ApiKeyResource = {
  name: string;
  uid?: string;
  displayName?: string;
  createTime?: string;
  restrictions?: {
    apiTargets?: { service: string }[];
    browserKeyRestrictions?: { allowedReferrers: string[] };
    serverKeyRestrictions?: { allowedIps: string[] };
  };
};

function restrictions(input: Pick<CreateKeyInput, "services" | "application">) {
  const r: Record<string, unknown> = { apiTargets: input.services.map((service) => ({ service })) };
  if (input.application.type === "referrers") r.browserKeyRestrictions = { allowedReferrers: input.application.values };
  if (input.application.type === "ips") r.serverKeyRestrictions = { allowedIps: input.application.values };
  return r;
}

/** A stable, valid key ID (lowercase letters, digits, hyphens; 4-63 chars) derived from a request ID. */
export function keyIdFor(requestId: string) {
  return `k-${requestId.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40)}`;
}

export function createKey(tenantId: string, projectNumber: string, input: CreateKeyInput) {
  return googleRest<GoogleOperation>(tenantId, `${BASE}/projects/${projectNumber}/locations/global/keys`, {
    method: "POST",
    query: { keyId: input.keyId },
    body: { displayName: input.displayName, restrictions: restrictions(input) },
  });
}

export function getOperation(tenantId: string, name: string) {
  return googleRest<GoogleOperation>(tenantId, `${BASE}/${name}`);
}

export function getKey(tenantId: string, name: string) {
  return googleRest<ApiKeyResource>(tenantId, `${BASE}/${name}`);
}

export async function getKeyString(tenantId: string, name: string) {
  const res = await googleRest<{ keyString?: string }>(tenantId, `${BASE}/${name}/keyString`);
  if (!res.keyString) throw new Error("Google did not return the key string.");
  return res.keyString;
}

export async function listKeys(tenantId: string, projectNumber: string): Promise<ApiKeyResource[]> {
  const out: ApiKeyResource[] = [];
  let pageToken: string | undefined;
  do {
    const page = await googleRest<{ keys?: ApiKeyResource[]; nextPageToken?: string }>(
      tenantId,
      `${BASE}/projects/${projectNumber}/locations/global/keys`,
      { query: { pageSize: "100", pageToken } },
    );
    out.push(...(page.keys ?? []));
    pageToken = page.nextPageToken || undefined;
  } while (pageToken);
  return out;
}

export function patchKey(
  tenantId: string,
  name: string,
  input: Pick<CreateKeyInput, "services" | "application">,
) {
  return googleRest<GoogleOperation>(tenantId, `${BASE}/${name}`, {
    method: "PATCH",
    query: { updateMask: "restrictions" },
    body: { restrictions: restrictions(input) },
  });
}

export function deleteKey(tenantId: string, name: string) {
  return googleRest<GoogleOperation>(tenantId, `${BASE}/${name}`, { method: "DELETE" });
}
