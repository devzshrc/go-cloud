import Link from "next/link";
import { requireUser } from "@/server/auth";
import { listOperations } from "@/server/operations";
import { reconcileRunning } from "@/server/apis";
import { EmptyState, PageBody, PageHeader } from "@/components/_common/shell";
import { ActivityList } from "@/components/projects/activity-list";

export const metadata = { title: "Activity" };

export default async function ActivityPage() {
  const user = await requireUser();
  await reconcileRunning(await listOperations(user.id, { limit: 20 }));
  const ops = await listOperations(user.id);
  return (
    <>
      <PageHeader title="Activity" description="Who changed what, and which Google account did it" />
      <PageBody>
        {ops.length ? (
          <ActivityList ops={ops} showProject />
        ) : (
          <EmptyState title="Nothing yet" body="Connections, API changes, and key events show up here." />
        )}
        <p className="caption-style text-subtle mt-3">
          Operations that were still running when a request ended are re-checked with Google each time you open this page.{" "}
          <Link href="/" className="text-brand-accent-text underline underline-offset-2">
            Back to projects
          </Link>
        </p>
      </PageBody>
    </>
  );
}
