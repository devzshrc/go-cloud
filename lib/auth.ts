import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { Pool } from "pg";

// Same pool as the rest of the app (server/db/pool.ts) when running inside Next.js. Built from the environment here
// so the Better Auth CLI can load this file without Next-only modules.
const globalForPool = globalThis as unknown as { __gcdPool?: Pool };
const pool = (globalForPool.__gcdPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 10 }));

const allowedEmails = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const googleSignInConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

// Sign-in is Google only. Better Auth shares the dashboard's Postgres; its tables (user, session, account,
// verification) are created by `bun run auth:migrate`.
export const auth = betterAuth({
  database: pool,
  emailAndPassword: { enabled: false },
  socialProviders: googleSignInConfigured
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          prompt: "select_account",
        },
      }
    : {},
  databaseHooks: {
    user: {
      create: {
        // Invite-only. With ALLOWED_EMAILS set, only those Google accounts can ever register. Without it, only the
        // first account (the administrator) can; sign-up closes afterwards.
        before: async (user) => {
          if (allowedEmails.length) {
            if (!allowedEmails.includes(user.email.toLowerCase())) {
              throw new APIError("FORBIDDEN", { message: "This Google account isn't allowed to use this dashboard." });
            }
            return;
          }
          const { rows } = await pool.query('SELECT 1 FROM "user" LIMIT 1');
          if (rows.length > 0) throw new APIError("FORBIDDEN", { message: "Sign-up is closed. Ask an administrator." });
        },
      },
    },
  },
  plugins: [nextCookies()], // keep last
});
