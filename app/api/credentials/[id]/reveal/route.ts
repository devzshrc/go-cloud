import { NextResponse, type NextRequest } from "next/server";
import { getUser, hasRecentSignIn } from "@/server/auth";
import { revealCredential } from "@/server/credentials";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

const headers = { "cache-control": "no-store, max-age=0", pragma: "no-cache" };

// Dedicated reveal endpoint: POST only, same-origin, signed in, signed in with Google within the last 10 minutes, rate limited, never cached.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(env.appUrl).origin) {
    return NextResponse.json({ error: "Bad origin." }, { status: 403, headers });
  }
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401, headers });

  if (!(await hasRecentSignIn())) {
    return NextResponse.json({ error: "Verify with Google to reveal secrets.", reauth: true }, { status: 403, headers });
  }

  const { id } = await params;
  const result = await revealCredential(user.id, id);
  return result.ok
    ? NextResponse.json({ value: result.value }, { headers })
    : NextResponse.json({ error: result.error }, { status: 400, headers });
}
