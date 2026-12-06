import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { one } from "@/server/db/pool";

export type User = { id: string; email: string; name: string; role: string };

/**
 * The signed-in dashboard user. Better Auth owns identity (its `user` table); the dashboard's `users` table maps the
 * same ID to a role. The first person to sign in becomes the administrator.
 */
export async function getUser(): Promise<User | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, email, name } = session.user;

  // Race-safe: only the very first insert sees an empty table.
  await one(
    `INSERT INTO users (id, email, name, role)
     VALUES ($1, $2, $3, CASE WHEN NOT EXISTS (SELECT 1 FROM users) THEN 'admin' ELSE 'member' END)
     ON CONFLICT DO NOTHING`,
    [id, email.toLowerCase(), name],
  );
  return one<User>("SELECT id, email, name, role FROM users WHERE id = $1", [id]);
}

export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/sign-in");
  return user;
}

/** True when the current session was created within the last 10 minutes (used before revealing secrets). */
export async function hasRecentSignIn(): Promise<boolean> {
  const session = await auth.api.getSession({ headers: await headers() });
  return Boolean(session && Date.now() - new Date(session.session.createdAt).getTime() < 10 * 60_000);
}
