import "server-only";

// Pre-flight checks for a Google OAuth client, so problems surface in the app instead of on Google's
// "Access blocked" page. Both probes use public endpoints and need no user.

export type OAuthIssue = {
  code: "client_not_found" | "bad_secret" | "redirect_uri_mismatch" | "unreachable";
  message: string;
};

const TIMEOUT_MS = 8000;

async function tokenProbe(clientId: string, clientSecret: string): Promise<OAuthIssue | null> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: "probe",
      redirect_uri: "http://localhost/probe",
      client_id: clientId,
      client_secret: clientSecret,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string };
  // A recognised client with a throwaway code answers invalid_grant. invalid_client means the ID or secret is wrong.
  if (body.error !== "invalid_client") return null;
  return /not found/i.test(body.error_description ?? "")
    ? { code: "client_not_found", message: "Google doesn’t recognise this client ID. Check it was copied in full from Google Auth Platform → Clients." }
    : { code: "bad_secret", message: "The client secret doesn’t match this client ID. Copy the secret again, or create a new one in Google Auth Platform." };
}

async function redirectProbe(clientId: string, redirectUri: string): Promise<OAuthIssue | null> {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: "openid email" }).toString();
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  const location = res.headers.get("location") ?? "";
  // A registered redirect URI continues to Google's sign-in; anything else lands on /signin/oauth/error.
  return location.includes("/signin/oauth/error")
    ? {
        code: "redirect_uri_mismatch",
        message: `Add ${redirectUri} to “Authorized redirect URIs” on this client in Google Auth Platform → Clients, then save. It can take a few minutes to apply.`,
      }
    : null;
}

export type OAuthCheck = { ok: boolean; issues: OAuthIssue[] };

const cache = new Map<string, { at: number; result: OAuthCheck }>();

/** Checks credentials and every redirect URI. Results are cached briefly so pages stay fast. */
export async function checkOAuthClient(clientId: string, clientSecret: string, redirectUris: string[], { fresh = false } = {}): Promise<OAuthCheck> {
  const key = `${clientId}|${clientSecret.length}|${redirectUris.join(",")}`;
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < 30_000) return hit.result;

  const issues: OAuthIssue[] = [];
  try {
    const credential = await tokenProbe(clientId, clientSecret);
    if (credential) {
      issues.push(credential);
    } else {
      for (const uri of redirectUris) {
        const issue = await redirectProbe(clientId, uri);
        if (issue) issues.push(issue);
      }
    }
  } catch {
    issues.push({ code: "unreachable", message: "Couldn’t reach Google to verify these credentials. Check the server’s network access." });
  }
  const result = { ok: issues.length === 0, issues };
  // Don't cache network failures.
  if (!issues.some((i) => i.code === "unreachable")) cache.set(key, { at: Date.now(), result });
  return result;
}
