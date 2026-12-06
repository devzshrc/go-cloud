import { requireUser } from "@/server/auth";
import { oauthAppClientId, oauthAppConfigured, oauthAppStatus } from "@/server/connections";
import { env } from "@/server/env";
import { PageBody, PageHeader } from "@/components/_common/shell";
import OAuthAppForm from "@/components/accounts/oauth-app-form";
import CopyField from "@/components/_common/copy-field";
import Tag from "@/components/_ui/tag";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const [configured, clientId, status] = await Promise.all([oauthAppConfigured(), oauthAppClientId(), oauthAppStatus()]);
  const admin = user.role === "admin";

  return (
    <>
      <PageHeader title="Settings" description="The Google OAuth app this dashboard uses to sign people in" />
      <PageBody className="flex flex-col gap-6">
        <section className="border-border bg-card shadow-card flex flex-col gap-4 rounded-xl border p-5">
          <div className="flex items-center gap-2">
            <h2>Google OAuth app</h2>
            <Tag tone={status?.ok ? "green" : "amber"}>{!configured ? "Not configured" : status?.ok ? "Verified with Google" : "Needs attention"}</Tag>
          </div>
          <p className="text-subtle">
            This is the one OAuth client that every connected Google account signs in through. Its credentials are encrypted with your
            Corsair key and stored in your database. Nothing leaves your infrastructure.
          </p>

          <ol className="text-soft flex list-decimal flex-col gap-2 pl-5">
            <li>
              In <a className="text-brand-accent-text underline underline-offset-2" href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noreferrer">Google Auth Platform → Clients</a>, create an OAuth client of type <b>Web application</b>.
            </li>
            <li>Add the redirect URI below, exactly as shown.</li>
            <li>
              Under <b>Data access</b>, make sure <code className="font-mono text-[13px]">openid</code>, <code className="font-mono text-[13px]">email</code> and <code className="font-mono text-[13px]">cloud-platform</code> are allowed. Choose an audience that includes the accounts you’ll connect.
            </li>
            <li>
              In the project that owns this client, enable <b>Cloud Resource Manager API</b>, <b>Service Usage API</b>, <b>Cloud Billing API</b> and <b>API Keys API</b>. Google bills quota to that project. Set <code className="font-mono text-[13px]">GOOGLE_QUOTA_PROJECT</code> if you prefer another one.
            </li>
            <li>Paste the client ID and secret here.</li>
          </ol>

          <p className="text-subtle">
            If <code className="font-mono text-[13px]">GOOGLE_CLIENT_ID</code> and <code className="font-mono text-[13px]">GOOGLE_CLIENT_SECRET</code> are set on the server, the same client is used for sign-in and for connecting accounts, and nothing needs to be pasted here. Add both redirect URIs to it.
          </p>
          <CopyField label="Redirect URI: dashboard sign-in" value={`${env.appUrl}/api/auth/callback/google`} />
          <CopyField label="Redirect URI: connecting Google accounts" value={env.callbackUrl} />
          {status && !status.ok ? (
            <ul role="alert" className="border-(--tag-amber-border) bg-(--tag-amber-bg) text-(--tag-amber-text) flex flex-col gap-1 rounded-lg border px-3 py-2">
              {status.issues.map((i) => (
                <li key={i.code}>{i.message}</li>
              ))}
            </ul>
          ) : null}
          {clientId ? <p className="caption-style text-subtle">Current client ID: <span className="font-mono">{clientId}</span></p> : null}
          {admin ? <OAuthAppForm configured={configured} /> : <p className="text-subtle">Ask an administrator to change this.</p>}
        </section>
      </PageBody>
    </>
  );
}
