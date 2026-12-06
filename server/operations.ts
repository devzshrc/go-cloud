import "server-only";
import { one, query } from "@/server/db/pool";
import { newId } from "@/server/ids";

export type OperationStatus = "queued" | "running" | "succeeded" | "failed" | "needs_attention";

export type Operation = {
  id: string;
  owner_id: string;
  connection_id: string | null;
  project_number: string | null;
  kind: string;
  summary: string;
  request_id: string;
  status: OperationStatus;
  google_operation: string | null;
  input: Record<string, unknown>;
  result: Record<string, unknown> | null;
  error: string | null;
  created_at: Date;
  updated_at: Date;
  account_email?: string | null;
};

type Start = {
  ownerId: string;
  connectionId?: string | null;
  projectNumber?: string | null;
  kind: string;
  summary: string;
  requestId: string;
  input?: Record<string, unknown>;
};

/** Stores the job before any write is issued. A repeated requestId returns the existing job. */
export async function startOperation(s: Start): Promise<{ op: Operation; created: boolean }> {
  const inserted = await one<Operation>(
    `INSERT INTO operations (id, owner_id, connection_id, project_number, kind, summary, request_id, status, input)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'running',$8)
     ON CONFLICT (owner_id, request_id) DO NOTHING RETURNING *`,
    [newId("op"), s.ownerId, s.connectionId ?? null, s.projectNumber ?? null, s.kind, s.summary, s.requestId, JSON.stringify(s.input ?? {})],
  );
  if (inserted) return { op: inserted, created: true };
  const op = await one<Operation>("SELECT * FROM operations WHERE owner_id = $1 AND request_id = $2", [s.ownerId, s.requestId]);
  return { op: op!, created: false };
}

export async function updateOperation(
  id: string,
  patch: { status?: OperationStatus; googleOperation?: string | null; result?: Record<string, unknown> | null; error?: string | null },
) {
  await query(
    `UPDATE operations SET
       status = COALESCE($2, status),
       google_operation = COALESCE($3, google_operation),
       result = COALESCE($4, result),
       error = $5,
       updated_at = NOW()
     WHERE id = $1`,
    [id, patch.status ?? null, patch.googleOperation ?? null, patch.result ? JSON.stringify(patch.result) : null, patch.error ?? null],
  );
}

/** Records a one-shot event (connect, reveal, ...) in the same feed. */
export async function logActivity(a: {
  ownerId: string;
  connectionId?: string | null;
  projectNumber?: string | null;
  kind: string;
  summary: string;
  status: "succeeded" | "failed";
  error?: string;
}) {
  await query(
    `INSERT INTO operations (id, owner_id, connection_id, project_number, kind, summary, request_id, status, error)
     VALUES ($1,$2,$3,$4,$5,$6,$1,$7,$8)`,
    [newId("op"), a.ownerId, a.connectionId ?? null, a.projectNumber ?? null, a.kind, a.summary, a.status, a.error ?? null],
  );
}

export function listOperations(ownerId: string, opts: { projectNumber?: string; limit?: number } = {}) {
  return query<Operation>(
    `SELECT o.*, c.email AS account_email FROM operations o
     LEFT JOIN connections c ON c.id = o.connection_id
     WHERE o.owner_id = $1 AND ($2::text IS NULL OR o.project_number = $2)
     ORDER BY o.created_at DESC LIMIT $3`,
    [ownerId, opts.projectNumber ?? null, opts.limit ?? 100],
  );
}

export function getOperation(ownerId: string, id: string) {
  return one<Operation>("SELECT * FROM operations WHERE id = $1 AND owner_id = $2", [id, ownerId]);
}
