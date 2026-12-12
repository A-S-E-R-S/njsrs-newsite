import Link from "next/link";
import { all } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/admin";
import { createTestDataAction, clearTestDataAction } from "@/app/actions/admin";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Alert, Card, secondaryButtonClass, dangerButtonClass } from "@/components/ui";

export default async function TestDataPage({ params }: { params: Promise<{ chapter: string }> }) {
  const { chapter: slug } = await params;
  await requireChapterAdmin(slug);
  const sandbox = await all<{ slug: string; name: string }>("SELECT slug, name FROM chapters WHERE slug = ?", `${slug}-sandbox`).catch(() => []);
  return (
    <div className="space-y-6">
      <Card title="Isolated test sandbox">
        <Alert tone="warning">
          Sandbox records live in a separate unpublished event. They do not count toward live registrations, payments, judging, email reminders, or public pages.
        </Alert>
        <p className="mt-4 text-sm font-light">Use this to rehearse student, SRA, judge, document-review, and admin workflows before opening registration. Test accounts use invalid email addresses and no messages are sent.</p>
        {sandbox.length ? (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link href={`/admin/${sandbox[0].slug}`} className={secondaryButtonClass}>Open test admin panel</Link>
            <ActionForm action={clearTestDataAction}>
              <input type="hidden" name="chapter" value={slug} />
              <SubmitButton className={dangerButtonClass} confirm="Delete the isolated test sandbox and all of its test records? Live event data will not be changed.">Clear test sandbox</SubmitButton>
            </ActionForm>
          </div>
        ) : (
          <ActionForm action={createTestDataAction} className="mt-5">
            <input type="hidden" name="chapter" value={slug} />
            <SubmitButton>Create isolated test data</SubmitButton>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
