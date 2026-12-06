# Google Cloud Dashboard

A private, self-hosted dashboard for managing Google Cloud projects across several Google accounts. Connect your accounts once, then find any project they can reach, enable APIs, and create restricted API keys or set up OAuth clients. Every action shows which Google account it uses.

Built with Next.js 16 (App Router), PostgreSQL, [Better Auth](https://better-auth.com) for dashboard sign-in, and [Corsair](https://corsair.dev) with the `@corsair-dev/googlecloud` plugin for Google Cloud access.

## Features

- **Multiple Google accounts.** Connect as many accounts as you like. Each one gets its own encrypted OAuth grant. Reconnecting checks that the same Google identity came back before replacing the grant.
- **One project list.** Projects from all connected accounts appear in a single list, with duplicates merged. You can search by name, ID, number, or account, and look up a project by ID when Google's search index hasn't caught up.
- **APIs.** Search enabled and available services, enable several at once, or disable one. Long-running Google operations are tracked and reconciled.
- **API keys.** Create keys limited to specific APIs and callers (web referrers or server IPs), edit those limits, and revoke keys. Key strings are stored encrypted. If Google creates a key but saving it fails, you can retry the save without creating a duplicate key.
- **Guided OAuth client setup.** Pick a recipe (Drive, Gmail, Calendar, Sheets, Docs, Sign in with Google, or your own list of APIs). The dashboard enables the APIs that recipe needs, links to the right Google Auth Platform pages, and stores the client ID and secret you import.
- **Activity log.** Shows who changed what, which Google account made the change, and whether it succeeded.
- **Secret reveal.** Secrets are revealed only through a POST endpoint that checks the origin, requires a Google sign-in from the last 10 minutes, and is never cached.

## Requirements

- [Bun](https://bun.sh) 1.4+
- PostgreSQL 14+
- A Google Cloud project to own the dashboard's OAuth client

## Getting started

1. **Install dependencies**

   ```bash
   bun install
   ```

2. **Start Postgres.** The example config expects it on port 5443:

   ```bash
   docker run -d --name gcd-postgres -p 5443:5432 \
     -e POSTGRES_PASSWORD=gcd -e POSTGRES_DB=gcd postgres:17
   ```

3. **Configure the environment**

   ```bash
   cp .env.example .env.local
   ```

   Generate each secret with `openssl rand -base64 32`, then fill in `.env.local` (see [Environment variables](#environment-variables)).

4. **Create a Google OAuth client.** In [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), create a **Web application** client and add both redirect URIs:

   ```
   http://localhost:3000/api/auth/callback/google      # dashboard sign-in
   http://localhost:3000/api/oauth/google/callback     # connecting Google accounts
   ```

   Under **Data access**, allow the `openid`, `email`, and `cloud-platform` scopes. Choose an audience that includes every account you plan to connect. In the project that owns the client, enable the **Cloud Resource Manager**, **Service Usage**, **Cloud Billing**, and **API Keys** APIs.

5. **Run the migrations.** This command creates the Corsair tables, the dashboard tables, and the Better Auth tables. It is safe to run again.

   ```bash
   bun run db:migrate
   ```

6. **Start the dev server**

   ```bash
   bun dev
   ```

   Open [http://localhost:3000](http://localhost:3000) and sign in with Google. The first account to sign in becomes the administrator. Then open **Accounts → Connect Google account**.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Postgres connection string. |
| `APP_URL` | Yes | Public base URL. Use HTTPS in production. Enables secure cookies when it starts with `https://`. |
| `CORSAIR_KEK` | Yes | Key-encryption key for Corsair's stored grants. **Do not rotate it without re-encrypting the stored keys.** |
| `VAULT_KEY` | Yes | A separate key for the dashboard's vault of saved API keys and OAuth secrets. |
| `BETTER_AUTH_SECRET` | Yes | Better Auth session secret. |
| `BETTER_AUTH_URL` | Yes | Usually the same value as `APP_URL`. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Yes | OAuth client used for dashboard sign-in. When set, it is also used to connect Google Cloud accounts. Otherwise an admin can paste a client in **Settings**. |
| `ALLOWED_EMAILS` | No | Comma-separated allowlist of emails that can sign in. When unset, only the first account to sign in can register. |
| `GOOGLE_QUOTA_PROJECT` | No | Project that Service Usage and API Keys calls are billed to. Defaults to the project that owns the OAuth client. |

## Scripts

| Command | What it does |
| --- | --- |
| `bun dev` | Starts the development server. |
| `bun run build` / `bun start` | Builds and serves the production app. |
| `bun run db:migrate` | Applies `server/db/corsair.sql` and `server/db/schema.sql`, then the Better Auth migrations. |
| `bun run auth:migrate` | Runs only the Better Auth migrations, through its CLI. |
| `bun run lint` | Runs ESLint. |
| `bun run typecheck` | Runs `tsc --noEmit`. |

## Project structure

```
app/
  (app)/                 Signed-in pages: projects, project APIs/credentials, accounts, activity, settings
  api/auth/[...all]/     Better Auth handler
  api/oauth/google/      Callback for connecting Google accounts
  api/credentials/[id]/reveal/   Secret reveal endpoint (POST only)
  connect/               Starts the Corsair OAuth flow
  sign-in/               Sign-in page
  actions.ts             Server Actions for every change the dashboard makes
components/              UI, grouped by feature (accounts, projects, credentials) plus shared _ui and _common
lib/                     Better Auth config, integration recipes, utilities
server/
  corsair.ts             Corsair instance (multi-tenant, manual OAuth) and plugin scope extensions
  connections.ts         Connect, reconnect, and disconnect, plus the OAuth app config
  projects.ts            Project index and per-project authorization
  apis.ts                Enable and disable services, reconcile operations
  credentials.ts         API key lifecycle, OAuth client import, secret reveal
  operations.ts          Operation tracking and the activity log
  google/                Google REST calls (discovery, API Keys v2, polling, OAuth client checks)
  vault/crypto.ts        Encryption for stored secrets
  db/                    Pool and SQL schema
proxy.ts                 Sends visitors without a session cookie to /sign-in
scripts/migrate.ts       Migration runner
```

[PLAN.md](PLAN.md) covers the design: data ownership, how connecting accounts works, how secrets are handled, and the planned build order.

## Security notes

- Google grants are encrypted by Corsair with `CORSAIR_KEK`. Saved API keys and OAuth secrets are encrypted separately with `VAULT_KEY`. Store both keys in your deployment's secret manager, and use different keys for development, staging, and production.
- Lists and Server Action responses never include secret values. The only way to read a secret is the reveal endpoint.
- Signing up is invite-only. Use `ALLOWED_EMAILS`, or rely on the default, where only the first account to sign in can register.
- When you disconnect an account, the dashboard deletes its local grant. It doesn't revoke the dashboard's access on Google's side. Do that from the Google Account's security settings.

## Deploying

Serve the app over HTTPS, set `APP_URL` and `BETTER_AUTH_URL` to the public URL, and add the production redirect URIs to the OAuth client. Run `bun run db:migrate` before each start. Google limits refresh tokens to seven days for external OAuth apps in **Testing** mode, so publish the app in Google Auth Platform before giving it to a wider group.
