import "server-only";
import { Pool } from "pg";
import { env } from "@/server/env";

const globalForPool = globalThis as unknown as { __gcdPool?: Pool };

export const pool: Pool = (globalForPool.__gcdPool ??= new Pool({
  connectionString: env.databaseUrl,
  max: 10,
}));

export async function query<T extends object = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query(text, params);
  return result.rows as T[];
}

export async function one<T extends object = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  return (await query<T>(text, params))[0] ?? null;
}
