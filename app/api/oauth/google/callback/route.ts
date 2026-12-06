import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/server/auth";
import { completeConnect } from "@/server/connections";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

// Corsair manual mode, step 4. The redirect URI registered with Google must equal APP_URL + this path exactly.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const back = (query: Record<string, string>) => {
    const url = new URL("/accounts", env.appUrl);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const res = NextResponse.redirect(url);
    res.headers.set("cache-control", "no-store");
    return res;
  };

  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login", env.appUrl));

  const error = params.get("error");
  if (error) {
    return back({ connect_error: ({
      access_denied: "Google didn’t grant access. If the app is in Testing, add this Google account under Audience → Test users, or you may have declined.",
      invalid_scope: "Google rejected a requested scope. Under Data access, add openid, email and cloud-platform.",
      redirect_uri_mismatch: "The redirect URI isn’t registered on the Google client. Add it under Authorized redirect URIs.",
    } as Record<string, string>)[error] ?? `Google did not complete the sign-in (${error}).` });
  }
  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state) return back({ connect_error: "Google returned an incomplete response." });

  const result = await completeConnect(user.id, code, state);
  return result.ok ? back({ connected: result.email }) : back({ connect_error: result.message });
}
