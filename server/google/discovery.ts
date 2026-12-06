import "server-only";
import { gcp, googleRest, type GoogleOperation } from "./client";

export type DiscoveredProject = {
  projectNumber: string;
  projectId: string;
  name: string;
  state: string;
  parent: string | null;
};

/** Every ACTIVE project this account can see, following page tokens. */
export async function searchProjects(tenantId: string): Promise<DiscoveredProject[]> {
  const out: DiscoveredProject[] = [];
  let pageToken: string | undefined;
  do {
    const page = await gcp(tenantId).api.resourceManager.projects.search({
      query: "state:ACTIVE",
      pageSize: 100,
      ...(pageToken ? { pageToken } : {}),
    });
    for (const p of page.projects ?? []) {
      const number = String(p.name ?? "").replace("projects/", "");
      if (!number || !p.projectId) continue;
      out.push({
        projectNumber: number,
        projectId: p.projectId,
        name: p.displayName || p.projectId,
        state: p.state ?? "ACTIVE",
        parent: p.parent ?? null,
      });
    }
    pageToken = page.nextPageToken ?? undefined;
  } while (pageToken);
  return out;
}

/** Search is eventually consistent, so also allow lookup by project ID or number. */
export async function getProject(tenantId: string, idOrNumber: string): Promise<DiscoveredProject | null> {
  const p = await gcp(tenantId).api.resourceManager.projects.get({ name: `projects/${idOrNumber}` });
  const number = String(p.name ?? "").replace("projects/", "");
  if (!number || !p.projectId) return null;
  return {
    projectNumber: number,
    projectId: p.projectId,
    name: p.displayName || p.projectId,
    state: p.state ?? "ACTIVE",
    parent: p.parent ?? null,
  };
}

export type ServiceRow = { id: string; title: string; description: string; enabled: boolean };

/** All services for a project, enabled and available, in one pass. */
export async function listServices(tenantId: string, projectNumber: string): Promise<ServiceRow[]> {
  const out: ServiceRow[] = [];
  let pageToken: string | undefined;
  do {
    const page = await gcp(tenantId).api.serviceUsage.services.list({
      parent: `projects/${projectNumber}`,
      pageSize: 200,
      ...(pageToken ? { pageToken } : {}),
    });
    for (const s of page.services ?? []) {
      const config = (s.config ?? {}) as { name?: string; title?: string; documentation?: { summary?: string } };
      const id = config.name ?? String(s.name ?? "").split("/").pop();
      if (!id) continue;
      out.push({
        id,
        title: config.title ?? id,
        description: config.documentation?.summary ?? "",
        enabled: s.state === "ENABLED",
      });
    }
    pageToken = page.nextPageToken ?? undefined;
  } while (pageToken);
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

export async function enabledServiceIds(tenantId: string, projectNumber: string): Promise<Set<string>> {
  const rows = await listServices(tenantId, projectNumber);
  return new Set(rows.filter((r) => r.enabled).map((r) => r.id));
}

export async function batchEnable(tenantId: string, projectNumber: string, serviceIds: string[]): Promise<GoogleOperation> {
  return (await gcp(tenantId).api.serviceUsage.services.batchEnable({
    parent: `projects/${projectNumber}`,
    serviceIds,
  })) as GoogleOperation;
}

export async function disableService(tenantId: string, projectNumber: string, serviceId: string): Promise<GoogleOperation> {
  return (await gcp(tenantId).api.serviceUsage.services.disable({
    name: `projects/${projectNumber}/services/${serviceId}`,
    disableDependentServices: false,
  })) as GoogleOperation;
}

export async function getServiceOperation(tenantId: string, name: string): Promise<GoogleOperation> {
  return (await gcp(tenantId).api.serviceUsage.operations.get({ name })) as GoogleOperation;
}

export async function getBilling(tenantId: string, projectNumber: string): Promise<boolean | null> {
  try {
    const info = await gcp(tenantId).api.billing.projects.getBillingInfo({ name: `projects/${projectNumber}` });
    return Boolean(info.billingEnabled);
  } catch {
    return null; // unreadable is distinct from disabled
  }
}

export type GoogleIdentity = { sub: string; email: string; emailVerified: boolean };

export async function fetchIdentity(tenantId: string): Promise<GoogleIdentity> {
  const info = await googleRest<{ sub?: string; email?: string; email_verified?: boolean }>(
    tenantId,
    "https://openidconnect.googleapis.com/v1/userinfo",
  );
  if (!info.sub || !info.email) throw new Error("Google did not return an account identity.");
  return { sub: info.sub, email: info.email, emailVerified: info.email_verified === true };
}
