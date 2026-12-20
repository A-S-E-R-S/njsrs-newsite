import { requireChapterAdmin } from "@/lib/admin";
import { deleteChapterAction, updateChapterEventSettingsAction, updateChapterIdentityAction, updateRegistrationSettingsAction } from "@/app/actions/admin";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Card, DefinitionList, Field, Input, Textarea, dangerButtonClass } from "@/components/ui";
import { EVENT_DEFAULT_ISO } from "@/lib/event";

type Props = { params: Promise<{ chapter: string }> };

function Toggle({ name, label, hint, checked }: { name: string; label: string; hint: string; checked: boolean }) {
  return (
    <label className="flex items-start gap-3 border-2 border-brand-pale p-4">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-1 h-5 w-5 accent-brand" />
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-xs font-light text-ink-soft">{hint}</span>
      </span>
    </label>
  );
}

export default async function ChapterSettingsPage({ params }: Props) {
  const { chapter: slug } = await params;
  const { chapter: c, scope } = await requireChapterAdmin(slug);
  return (
    <div className="space-y-6">
      <Card title="Dates, deadlines, and event-day settings">
        <p className="mb-5 text-sm font-light">Configure the dates, announcement, venue, schedule, fee, and award information used across the public site and dashboards.</p>
        <ActionForm action={updateChapterEventSettingsAction} className="space-y-5">
          <input type="hidden" name="chapter" value={slug} />
          <Field label="Announcement" hint="Optional banner, such as Registration closes March 1."><Textarea name="announcement" rows={2} defaultValue={c.announcement} /></Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Event date"><Input name="eventDate" type="date" defaultValue={c.eventDate ?? EVENT_DEFAULT_ISO.fair} /></Field>
            <Field label="Event time / format" hint="For example: 8:30 AM–5:30 PM, in person."><Input name="eventDetails" defaultValue={c.eventDetails} /></Field>
            <Field label="Registration opens"><Input name="registrationOpenDate" type="date" defaultValue={c.registrationOpenDate ?? EVENT_DEFAULT_ISO.registrationOpen} /></Field>
            <Field label="Registration deadline"><Input name="registrationDeadline" type="date" defaultValue={c.registrationDeadline ?? EVENT_DEFAULT_ISO.registration} /></Field>
            <Field label="Preliminary judging starts"><Input name="preliminaryJudgingStart" type="date" defaultValue={c.preliminaryJudgingStart ?? ""} /></Field>
            <Field label="Preliminary judging ends"><Input name="preliminaryJudgingEnd" type="date" defaultValue={c.preliminaryJudgingEnd ?? ""} /></Field>
            <Field label="Payment deadline"><Input name="paymentDeadline" type="date" defaultValue={c.paymentDeadline ?? EVENT_DEFAULT_ISO.payment} /></Field>
            <Field label="Internal school review deadline"><Input name="internalReviewDeadline" type="date" defaultValue={c.internalReviewDeadline ?? EVENT_DEFAULT_ISO.internalReview} /></Field>
            <Field label="Fair participant selection"><Input name="finalistSelectionDate" type="date" defaultValue={c.finalistSelectionDate ?? EVENT_DEFAULT_ISO.finalistSelection} /></Field>
            <Field label="Finalist Google Slides deadline" hint="Shown to selected students; editable before and after selection."><Input name="presentationDeadline" type="date" defaultValue={c.presentationDeadline ?? c.eventDate ?? EVENT_DEFAULT_ISO.fair} /></Field>
            <Field label="Student entry fee" hint="For example: $30 per student. Leave blank if free."><Input name="studentFee" defaultValue={c.studentFee} /></Field>
          </div>
          <Field label="Venue"><Input name="venue" defaultValue={c.venue ?? ""} /></Field>
          <Field label="Event-day schedule" hint="One per line: time | title | description. Example: 8:30–11:00 AM | Category judging | Oral presentations."><Textarea name="eventSchedule" rows={8} defaultValue={c.eventSchedule ? (() => { try { return (JSON.parse(c.eventSchedule) as { time: string; title: string; description: string }[]).map((item) => `${item.time} | ${item.title} | ${item.description}`).join("\n"); } catch { return ""; } })() : ""} /></Field>
          <Field label="Special awards"><Textarea name="specialAwards" rows={3} defaultValue={c.specialAwards ?? ""} /></Field>
          <SubmitButton confirm="Save these event dates and deadlines? Existing public timelines and registration rules will update immediately.">Save dates and event settings</SubmitButton>
        </ActionForm>
      </Card>
      <Card title="Registration">
        <ActionForm action={updateRegistrationSettingsAction} className="space-y-5">
          <input type="hidden" name="chapter" value={slug} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Toggle name="sraOpen" label="SRA registration open" hint="Open this first: students need an SRA at their school." checked={c.regOpen.sra} />
            <Toggle name="studentOpen" label="Student registration open" hint="While open, students can also edit their project details." checked={c.regOpen.student} />
            <Toggle name="judgeOpen" label="Judge registration open" hint="Judges sign up and you approve them." checked={c.regOpen.judge} />
          </div>
          {!c.published && (
            <p className="text-sm text-amber-800">
              NJSRS is currently unpublished, so nobody can register until a full NJSRS administrator publishes it.
            </p>
          )}
          <Field label="Judge availability options" hint="One per line. Judges pick one when they register. Leave empty to skip the question.">
            <Textarea name="judgeAvailability" rows={4} defaultValue={c.judgeAvailability.join("\n")} maxLength={3000} />
          </Field>
          <SubmitButton confirm="Change registration availability? This can open or close registration for real participants.">Save registration settings</SubmitButton>
        </ActionForm>
      </Card>

      <Card title="NJSRS event identity">
        {scope.national ? (
          <ActionForm action={updateChapterIdentityAction} className="space-y-5">
            <input type="hidden" name="chapter" value={slug} />
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label="State / region name" required>
                <Input name="name" defaultValue={c.name} required maxLength={80} />
              </Field>
              <Field label="Short name" required hint="e.g. NJSRS">
                <Input name="shortName" defaultValue={c.shortName} required maxLength={20} />
              </Field>
              <input type="hidden" name="subdomain" value={c.subdomain ?? ""} />
            </div>
            <Field label="Full name" required>
              <Input name="fullName" defaultValue={c.fullName} required maxLength={150} />
            </Field>
            <div className="flex flex-wrap items-end gap-6">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="published" defaultChecked={c.published} className="h-5 w-5 accent-brand" />
                Published (listed publicly and open for registration)
              </label>
              <Field label="Sort order" className="w-28">
                <Input name="sortOrder" type="number" defaultValue={c.sortOrder} />
              </Field>
            </div>
            <p className="text-xs font-light text-ink-soft">URL slug: /chapters/{slug} (fixed once created)</p>
            <SubmitButton>Save identity</SubmitButton>
          </ActionForm>
        ) : (
          <>
            <DefinitionList
              items={[
                ["Name", c.name],
                ["Short name", c.shortName],
                ["Full name", c.fullName],
                ["Published", c.published ? "Yes" : "No (draft)"],
              ]}
            />
            <p className="mt-4 text-xs font-light text-ink-soft">
              Ask a full NJSRS administrator to change these.
            </p>
          </>
        )}
      </Card>

      {scope.national && (
        <Card title="Delete event record">
          <p className="mb-4 text-sm font-light">
            Only possible when the event has no registrations. Otherwise unpublish it.
          </p>
          <ActionForm action={deleteChapterAction} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="chapter" value={slug} />
            <Field label={`Type "${slug}" to confirm`}>
              <Input name="confirm" autoComplete="off" />
            </Field>
            <SubmitButton className={dangerButtonClass} pendingText="Deleting...">
              Delete chapter
            </SubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
