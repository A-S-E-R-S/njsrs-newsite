import { requireChapterAdmin } from "@/lib/admin";
import { sendAdminEmailAction } from "@/app/actions/email-admin";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, Select, Textarea, secondaryButtonClass } from "@/components/ui";

export default async function AdminEmailPage({ params }: { params: Promise<{ chapter: string }> }) {
  const { chapter: slug } = await params;
  await requireChapterAdmin(slug);
  return (
    <Card title="Email sending">
      <p className="mb-5 text-sm font-light">Send a plain-text message to specific recipients from an approved NJSRS address. Separate multiple addresses with commas, spaces, semicolons, or new lines. Maximum 50 recipients per message.</p>
      <ActionForm action={sendAdminEmailAction} className="space-y-5">
        <input type="hidden" name="chapter" value={slug} />
        <Field label="From" required hint="Only these two sender addresses are available to administrators.">
          <Select name="sender" defaultValue="registration" required>
            <option value="registration">registration@asers.org</option>
            <option value="director">fairdirector@asers.org</option>
          </Select>
        </Field>
        <Field label="Recipients" required hint="Use specific addresses only; this tool is for event operations, not bulk marketing.">
          <Textarea name="recipients" rows={4} required placeholder="student@example.com\nsra@example.com" />
        </Field>
        <Field label="Subject" required><Input name="subject" required maxLength={200} /></Field>
        <Field label="Message" required><Textarea name="body" rows={12} required maxLength={10000} placeholder="Write your message..." /></Field>
        <SubmitButton className={secondaryButtonClass} pendingText="Sending..." confirm="Send this email to every listed recipient now?">Confirm and send email</SubmitButton>
      </ActionForm>
    </Card>
  );
}
