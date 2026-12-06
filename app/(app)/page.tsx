import Link from "next/link";
import { requireUser } from "@/server/auth";
import { listConnections, oauthAppConfigured } from "@/server/connections";
import { listProjects } from "@/server/projects";
import { EmptyState, PageBody, PageHeader } from "@/components/_common/shell";
import ConnectButton from "@/components/accounts/connect-button";
import ProjectsTable from "@/components/projects/projects-table";
import Button from "@/components/_ui/button";

export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const user = await requireUser();
  const [accounts, projects, configured] = await Promise.all([listConnections(user.id), listProjects(user.id), oauthAppConfigured()]);

  return (
    <>
      <PageHeader
        title="Projects"
        description={
          projects.length
            ? `${projects.length} project${projects.length === 1 ? "" : "s"} across ${accounts.length} Google account${accounts.length === 1 ? "" : "s"}`
            : "Every Google Cloud project your connected accounts can reach"
        }
        actions={accounts.length && configured ? <ConnectButton label="Connect another account" variant="secondary" size="sm" /> : null}
      />
      <PageBody>
        {!configured ? (
          <EmptyState
            title="Add your Google OAuth app first"
            body="Google needs to know which app is asking for access. Paste its client ID and secret once in Settings. They're stored encrypted in your database."
            action={
              <Button href="/settings" variant="primary" size="md">
                Open Settings
              </Button>
            }
          />
        ) : accounts.length === 0 ? (
          <EmptyState
            title="Connect a Google account"
            body="Sign in with Google to see its projects, enable APIs, and create keys. You can connect as many accounts as you need."
            action={<ConnectButton />}
          />
        ) : projects.length === 0 ? (
          <EmptyState
            title="No projects found yet"
            body="Your connected accounts didn't list any active projects. Refresh an account, or connect one that has access."
            action={
              <Button href="/accounts" variant="secondary" size="md">
                Go to Accounts
              </Button>
            }
          />
        ) : (
          <ProjectsTable
            projects={projects}
            accounts={accounts.map((a) => ({ id: a.id, email: a.email, label: a.label }))}
          />
        )}
        {accounts.some((a) => a.status === "needs_reconnect") ? (
          <p className="text-subtle mt-4">
            Some accounts need to be reconnected. <Link href="/accounts" className="text-brand-accent-text underline underline-offset-2">Open Accounts</Link>.
          </p>
        ) : null}
      </PageBody>
    </>
  );
}
