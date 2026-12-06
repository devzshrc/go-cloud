import { redirect } from "next/navigation";
import Button from "@/components/_ui/button";
import { requireUser } from "@/server/auth";
import { resolveConnect } from "@/server/connections";

export const dynamic = "force-dynamic";

// Corsair manual mode, step 3: verify the signed state, then send the user to Google.
export default async function ConnectPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const user = await requireUser();
  const { state } = await searchParams;
  const oauthUrl = state ? await resolveConnect(user.id, state).catch(() => null) : null;
  if (oauthUrl) redirect(oauthUrl);

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <h1>This connect link isn’t valid</h1>
        <p className="text-subtle">It may have expired, been used already, or belong to a different sign-in. Start again from Accounts.</p>
        <Button href="/accounts" variant="primary" size="md">
          Back to accounts
        </Button>
      </div>
    </main>
  );
}
