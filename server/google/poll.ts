import "server-only";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polls a Google long-running operation with bounded backoff. Returns null when it is still running. */
export async function pollUntilDone(
  read: () => Promise<{ done?: boolean | null; error?: { message?: string | null } | null; response?: Record<string, unknown> | null }>,
  budgetMs = 25_000,
) {
  const started = Date.now();
  let delay = 800;
  for (;;) {
    const op = await read();
    if (op.done) return op;
    if (Date.now() - started + delay > budgetMs) return null;
    await sleep(delay);
    delay = Math.min(delay * 1.6, 4000);
  }
}
