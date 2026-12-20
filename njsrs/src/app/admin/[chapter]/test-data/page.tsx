import Link from "next/link";
import { all } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/admin";
import { createTestDataAction, clearTestDataAction, clearEventDataAction, clearRegistrationsAction } from "@/app/actions/admin";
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
      <Card title="Clear event data">
        <Alert tone="warning">These actions are permanent. Uploaded files are removed from R2 and cannot be recovered. Type the exact phrase shown before submitting.</Alert>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <ActionForm action={clearRegistrationsAction} className="border-2 border-red-200 p-4 space-y-3">
            <h2 className="font-medium text-red-800">Clear registrations</h2>
            <p className="text-sm font-light">Deletes this event&apos;s students, SRAs, judges, projects, schools, signatures, documents, judging setup, and event data. User login accounts are preserved.</p>
            <input name="chapter" type="hidden" value={slug} />
            <label className="block text-sm font-medium">Confirmation text<span className="mt-1 block text-xs font-light text-ink-soft">Type CLEAR REGISTRATIONS exactly.</span><input name="confirmation" required className="mt-2 w-full border-2 border-red-200 px-3 py-2 text-sm" /></label>
            <SubmitButton className={dangerButtonClass} confirm="Permanently clear all registrations, projects, schools, documents, and event data for this event? This cannot be undone.">Clear registrations</SubmitButton>
          </ActionForm>
          <ActionForm action={clearEventDataAction} className="border-2 border-amber-200 p-4 space-y-3">
            <h2 className="font-medium text-amber-800">Clear event operations</h2>
            <p className="text-sm font-light">Deletes judging rounds, assignments, scores, proctors, awards, sponsor inquiries, signatures, and uploaded documents. Registrations and schools remain.</p>
            <input name="chapter" type="hidden" value={slug} />
            <label className="block text-sm font-medium">Confirmation text<span className="mt-1 block text-xs font-light text-ink-soft">Type CLEAR EVENT DATA exactly.</span><input name="confirmation" required className="mt-2 w-full border-2 border-amber-200 px-3 py-2 text-sm" /></label>
            <SubmitButton className={dangerButtonClass} confirm="Permanently clear event operations, judging, awards, inquiries, signatures, and files? Registrations will remain.">Clear event data</SubmitButton>
          </ActionForm>
        </div>
      </Card>
    </div>
  );
}
