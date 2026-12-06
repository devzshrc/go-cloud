import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Cloud } from "lucide-react";
import { getUser } from "@/server/auth";
import { googleSignInConfigured } from "@/lib/auth";
import { checkOAuthClient } from "@/server/google/oauth-check";
import { env } from "@/server/env";
import SignInPreview from "@/components/_common/sign-in-preview";
import SignInForm from "@/components/_common/sign-in-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await getUser()) redirect("/");
  // Catch a wrong client ID, secret, or redirect URI here instead of on Google's "Access blocked" page.
  const check = googleSignInConfigured
    ? await checkOAuthClient(process.env.GOOGLE_CLIENT_ID!, process.env.GOOGLE_CLIENT_SECRET!, [`${env.appUrl}/api/auth/callback/google`])
    : null;
  return (
    <main className="bg-card grid min-h-dvh lg:grid-cols-[minmax(420px,1fr)_1.1fr]">
      <div className="flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center gap-2">
          <span className="bg-foreground text-white grid size-8 place-items-center">
            <Cloud aria-hidden className="size-4" />
          </span>
          <span className="lead-style font-medium">Cloud Console</span>
        </div>

        <div className="w-full max-w-[380px]">
          <h1 className="display-style">Every Google Cloud project, one calm place.</h1>
          <p className="text-soft mt-3 text-[14px]">
            Connect your Google accounts, turn on APIs and get restricted keys without opening the Cloud console.
          </p>
          <div className="mt-7">
            <Suspense>
              <SignInForm configured={googleSignInConfigured} problems={check?.issues.map((i) => i.message) ?? []} />
            </Suspense>
          </div>
        </div>

        <p className="caption-style text-subtle max-w-[380px]">
          Credentials are encrypted with AES-256-GCM and stay in your own database.
        </p>
      </div>

      <div className="bg-background relative hidden items-center justify-center overflow-hidden p-10 lg:flex">
        <SignInPreview />
      </div>
    </main>
  );
}
