import "server-only";
import { authorizeProject } from "@/server/projects";
import { describeError } from "@/server/google/client";
import { batchEnable, disableService, getServiceOperation, listServices } from "@/server/google/discovery";
import { getOperation as getKeysOperation } from "@/server/google/apikeys";
import { startOperation, updateOperation, type Operation } from "@/server/operations";
import { finalizeKeyCreate } from "@/server/credentials";
import { pollUntilDone } from "@/server/google/poll";
import { one } from "@/server/db/pool";

export type ActionResult = { ok: true; operationId: string; pending?: boolean; message?: string } | { ok: false; error: string };

export async function enableApis(input: {
  ownerId: string;
  connectionId: string;
  projectNumber: string;
  serviceIds: string[];
  requestId: string;
}): Promise<ActionResult> {
  const { ownerId, connectionId, projectNumber, requestId } = input;
  const serviceIds = [...new Set(input.serviceIds)];
  if (!serviceIds.length) return { ok: false, error: "Choose at least one API." };
  try {
    const { connection, projectId } = await authorizeProject(ownerId, connectionId, projectNumber);
    const { op, created } = await startOperation({
      ownerId,
      connectionId,
      projectNumber,
      kind: "api.enable",
      summary: `Enable ${serviceIds.length === 1 ? serviceIds[0] : `${serviceIds.length} APIs`} on ${projectId}`,
      requestId,
      input: { serviceIds },
    });
    if (!created) return { ok: true, operationId: op.id, pending: op.status === "running" };

    // One Google batch is atomic and holds at most 20 services.
    for (let i = 0; i < serviceIds.length; i += 20) {
      const chunk = serviceIds.slice(i, i + 20);
      const started = await batchEnable(connection.tenant_id, projectNumber, chunk);
      if (started.name) await updateOperation(op.id, { googleOperation: started.name });
      const done = started.done
        ? started
        : started.name
          ? await pollUntilDone(() => getServiceOperation(connection.tenant_id, started.name!))
          : null;
      if (!done) return { ok: true, operationId: op.id, pending: true, message: "Google is still enabling these APIs." };
      if (done.error) {
        await updateOperation(op.id, { status: "failed", error: done.error.message ?? "Google rejected the request." });
        return { ok: false, error: done.error.message ?? "Google rejected the request." };
      }
    }
    await updateOperation(op.id, { status: "succeeded", result: { serviceIds } });
    return { ok: true, operationId: op.id, message: "Enabled. Calls can still return 403 for a minute or two while Google propagates the change." };
  } catch (error) {
    return fail(ownerId, requestId, error);
  }
}

export async function disableApi(input: {
  ownerId: string;
  connectionId: string;
  projectNumber: string;
  serviceId: string;
  requestId: string;
}): Promise<ActionResult> {
  const { ownerId, connectionId, projectNumber, serviceId, requestId } = input;
  try {
    const { connection, projectId } = await authorizeProject(ownerId, connectionId, projectNumber);
    const { op, created } = await startOperation({
      ownerId,
      connectionId,
      projectNumber,
      kind: "api.disable",
      summary: `Disable ${serviceId} on ${projectId}`,
      requestId,
      input: { serviceId },
    });
    if (!created) return { ok: true, operationId: op.id, pending: op.status === "running" };
    const started = await disableService(connection.tenant_id, projectNumber, serviceId);
    if (started.name) await updateOperation(op.id, { googleOperation: started.name });
    const done = started.done
      ? started
      : started.name
        ? await pollUntilDone(() => getServiceOperation(connection.tenant_id, started.name!))
        : null;
    if (!done) return { ok: true, operationId: op.id, pending: true };
    if (done.error) {
      await updateOperation(op.id, { status: "failed", error: done.error.message ?? "Google rejected the request." });
      return { ok: false, error: done.error.message ?? "Google rejected the request." };
    }
    await updateOperation(op.id, { status: "succeeded" });
    return { ok: true, operationId: op.id };
  } catch (error) {
    return fail(ownerId, requestId, error);
  }
}

async function fail(ownerId: string, requestId: string, error: unknown): Promise<ActionResult> {
  const message = describeError(error);
  const op = await one<{ id: string }>("SELECT id FROM operations WHERE owner_id = $1 AND request_id = $2", [ownerId, requestId]);
  if (op) await updateOperation(op.id, { status: "failed", error: message });
  return { ok: false, error: message };
}

export { listServices };

/**
 * Lazy worker: when pages that show activity load, resume any operation still marked running by asking Google
 * for its state. This is what lets a restart or timed-out request recover.
 */
export async function reconcileRunning(ops: Operation[]) {
  for (const op of ops.filter((o) => o.status === "running" && o.connection_id && Date.now() - +new Date(o.updated_at) > 5_000)) {
    try {
      const conn = await one<{ tenant_id: string }>("SELECT tenant_id FROM connections WHERE id = $1", [op.connection_id]);
      if (!conn) continue;
      if (op.kind === "api.enable" || op.kind === "api.disable") {
        if (!op.google_operation) continue;
        const g = await getServiceOperation(conn.tenant_id, op.google_operation);
        if (!g.done) continue;
        await updateOperation(op.id, g.error ? { status: "failed", error: g.error.message ?? "Google rejected the request." } : { status: "succeeded" });
      } else if (op.kind === "key.create" && op.google_operation) {
        const g = await getKeysOperation(conn.tenant_id, op.google_operation);
        if (!g.done) continue;
        if (g.error) await updateOperation(op.id, { status: "failed", error: g.error.message ?? "Google rejected the request." });
        else await finalizeKeyCreate(op.id);
      }
    } catch {
      // Leave it running; the next load tries again.
    }
  }
}
