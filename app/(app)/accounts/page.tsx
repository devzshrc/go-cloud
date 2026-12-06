import { requireUser } from "@/server/auth";
import { listConnections, oauthAppConfigured } from "@/server/connections";
import { EmptyState, PageBody, PageHeader } from "@/components/_common/shell";
import ConnectButton from "@/components/accounts/connect-button";
import AccountRow from "@/components/accounts/account-row";
import Button from "@/components/_ui/button";
import RefreshAll from "@/components/accounts/refresh-all";

export const metadata = { title: "Accounts" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ connected?: string; connect_error?: string }> }) {
  const user = await requireUser();
  const { connected, connect_error } = await searchParams;
  const [accounts, configured] = await Promise.all([listConnections(user.id), oauthAppConfigured()]);

  return (
    <>
      <PageHeader
        title="Accounts"
        description="Google accounts this dashboard can act as"
        actions={
          <>
            {accounts.length > 1 ? <RefreshAll /> : null}
            {configured ? <ConnectButton /> : null}
          </>
        }
      />
      <PageBody>
        {connected ? (
          <p role="status" className="border-(--tag-green-border) bg-(--tag-green-bg) text-(--tag-green-text) mb-4 rounded-lg border px-3 py-2">
            Connected {connected}.
          </p>
        ) : null}
        {connect_error ? (
          <p role="alert" className="border-(--tag-red-border) bg-(--tag-red-bg) text-(--tag-red-text) mb-4 rounded-lg border px-3 py-2">
            {connect_error}
          </p>
        ) : null}

        {!configured ? (
          <EmptyState
            title="Add your Google OAuth app first"
            body="Accounts connect through an OAuth app you own. Add its client ID and secret in Settings."
            action={
              <Button href="/settings" variant="primary" size="md">
                Open Settings
              </Button>
            }
          />
        ) : accounts.length === 0 ? (
          <EmptyState title="No accounts yet" body="Connect a Google account to discover its projects." action={<ConnectButton />} />
        ) : (
          <ul className="border-border bg-card shadow-card rounded-xl border">
            {accounts.map((a) => (
              <AccountRow
                key={a.id}
                account={{
                  id: a.id,
                  email: a.email,
                  label: a.label,
                  status: a.status,
                  project_count: a.project_count ?? 0,
                  last_discovery_at: a.last_discovery_at ? new Date(a.last_discovery_at).toISOString() : null,
                  last_error: a.last_error,
                }}
              />
            ))}
          </ul>
        )}
      </PageBody>
    </>
  );
}
