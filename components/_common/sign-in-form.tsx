"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Button from "@/components/_ui/button";
import { authClient } from "@/lib/auth-client";

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-4">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.1-4 1.1-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z" />
    </svg>
  );
}

export default function SignInForm({ configured, problems }: { configured: boolean; problems: string[] }) {
  const params = useSearchParams();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>(params.get("error") ? decodeURIComponent(params.get("error")!.replaceAll("_", " ")) : undefined);

  if (!configured) {
    return (
      <p role="alert" className="border-(--tag-amber-border) bg-(--tag-amber-bg) text-(--tag-amber-text) rounded-lg border px-3 py-2">
        Google sign-in isn’t configured. Set <code className="font-mono text-[13px]">GOOGLE_CLIENT_ID</code> and{" "}
        <code className="font-mono text-[13px]">GOOGLE_CLIENT_SECRET</code> on the server, then restart.
      </p>
    );
  }

  if (problems.length) {
    return (
      <div role="alert" className="border-(--tag-amber-border) bg-(--tag-amber-bg) text-(--tag-amber-text) flex flex-col gap-2 rounded-lg border px-3 py-2">
        <p className="font-medium">Google sign-in is set up incorrectly</p>
        {problems.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Button
        variant="secondary"
        size="md"
        className="h-10 w-full justify-center text-[14px]"
        disabled={pending}
        onClick={async () => {
          setError(undefined);
          setPending(true);
          const { error } = await authClient.signIn.social({ provider: "google", callbackURL: "/", errorCallbackURL: "/sign-in" });
          if (error) {
            setPending(false);
            setError(error.message ?? "Couldn’t start Google sign-in.");
          }
        }}
      >
        <GoogleMark />
        {pending ? "Opening Google…" : "Continue with Google"}
      </Button>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
