import { requireChapterAdmin } from "@/lib/admin";
import { updateChapterPageAction } from "@/app/actions/admin";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, Textarea } from "@/components/ui";
import { EVENT_DEFAULT_ISO } from "@/lib/event";

type Props = { params: Promise<{ chapter: string }> };

export default async function ChapterPageEditor({ params }: Props) {
  const { chapter: slug } = await params;
  const { chapter: c } = await requireChapterAdmin(slug);
  return (
    <Card title="Public NJSRS page">
      <p className="mb-6 text-sm font-light">
        Everything here appears on{" "}
        <a href="/competition" className="text-brand underline">
          nj.asers.org/competition
        </a>
        , on registration pages, and on registrants&apos; dashboards.
      </p>
      <ActionForm action={updateChapterPageAction} className="space-y-5">
        <input type="hidden" name="chapter" value={slug} />
        <Field label="Short description" required hint="One or two sentences, shown on the chapter list and at the top of your page.">
          <Textarea name="description" rows={3} defaultValue={c.description} required maxLength={1000} />
        </Field>
        <Field label="Announcement" hint="Optional banner, e.g. &quot;Registration closes March 1!&quot; Leave blank to hide.">
          <Textarea name="announcement" rows={2} defaultValue={c.announcement} maxLength={2000} />
        </Field>
        <Field label="About the chapter" hint="Longer page text. Leave a blank line between paragraphs.">
          <Textarea name="about" rows={10} defaultValue={c.about} maxLength={20000} />
        </Field>
        <Field label="Local rules" hint="Shown on the chapter's Rules page. Leave a blank line between paragraphs.">
          <Textarea name="localRules" rows={10} defaultValue={c.localRules} maxLength={20000} />
        </Field>
        <Field label="Past event photos" hint="One per line: image URL or /public path, optionally followed by | caption.">
          <Textarea
            name="photos"
            rows={6}
            defaultValue={c.photos.map((photo) => `${photo.src}${photo.caption ? ` | ${photo.caption}` : ""}`).join("\n")}
            maxLength={20000}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Event date">
            <Input name="eventDate" type="date" defaultValue={c.eventDate ?? EVENT_DEFAULT_ISO.fair} />
          </Field>
          <Field label="Event time / format" hint="e.g. 8:30 AM - 3:30 PM, in person">
            <Input name="eventDetails" defaultValue={c.eventDetails} maxLength={200} />
          </Field>
          <Field label="Registration opens" hint="Shown on the public timeline.">
            <Input name="registrationOpenDate" type="date" defaultValue={c.registrationOpenDate ?? EVENT_DEFAULT_ISO.registrationOpen} />
          </Field>
          <Field label="Registration deadline" hint="Shown to registrants. Close registration in Settings.">
            <Input name="registrationDeadline" type="date" defaultValue={c.registrationDeadline ?? EVENT_DEFAULT_ISO.registration} />
          </Field>
          <Field label="Preliminary judging starts" hint="Backend scheduling only; not shown publicly.">
            <Input name="preliminaryJudgingStart" type="date" defaultValue={c.preliminaryJudgingStart ?? ""} />
          </Field>
          <Field label="Preliminary judging ends" hint="Backend scheduling only; not shown publicly.">
            <Input name="preliminaryJudgingEnd" type="date" defaultValue={c.preliminaryJudgingEnd ?? ""} />
          </Field>
          <Field label="Payment deadline" hint="Shown in timelines and reminders. Leave blank to use the default.">
            <Input name="paymentDeadline" type="date" defaultValue={c.paymentDeadline ?? EVENT_DEFAULT_ISO.payment} />
          </Field>
          <Field label="Internal review deadline" hint="Shown in student guidance. Leave blank to use the default.">
            <Input name="internalReviewDeadline" type="date" defaultValue={c.internalReviewDeadline ?? EVENT_DEFAULT_ISO.internalReview} />
          </Field>
          <Field label="Fair participant selection" hint="When students learn whether they were selected for the fair. Default: March 15.">
            <Input name="finalistSelectionDate" type="date" defaultValue={c.finalistSelectionDate ?? EVENT_DEFAULT_ISO.finalistSelection} />
          </Field>
          <Field label="Student entry fee" hint="e.g. $30 per student. Leave blank if free.">
            <Input name="studentFee" defaultValue={c.studentFee} maxLength={100} />
          </Field>
        </div>
        <Field label="Venue">
          <Input name="venue" defaultValue={c.venue ?? ""} maxLength={300} />
        </Field>
        <Field label="Event-day schedule" hint="One per line: time | title | description. Leave blank to use the current default schedule.">
          <Textarea name="eventSchedule" rows={8} defaultValue={c.eventSchedule ? (() => { try { return (JSON.parse(c.eventSchedule) as { time: string; title: string; description: string }[]).map((item) => `${item.time} | ${item.title} | ${item.description}`).join("\n"); } catch { return ""; } })() : ""} placeholder="8:30–11:00 AM | Category judging | Oral presentations in assigned categories." maxLength={12000} />
        </Field>
        <Field label="Special awards" hint="Optional description shown with the event details.">
          <Textarea name="specialAwards" rows={3} defaultValue={c.specialAwards ?? ""} maxLength={5000} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Contact email">
            <Input name="email" type="email" defaultValue={c.email ?? ""} maxLength={254} />
          </Field>
          <Field label="Chapter website" hint="Optional, full URL">
            <Input name="site" type="url" defaultValue={c.site ?? ""} maxLength={300} placeholder="https://" />
          </Field>
          <Field label="Founded">
            <Input name="founded" defaultValue={c.founded ?? ""} maxLength={20} />
          </Field>
        </div>
        <SubmitButton>Save page</SubmitButton>
      </ActionForm>
    </Card>
  );
}
