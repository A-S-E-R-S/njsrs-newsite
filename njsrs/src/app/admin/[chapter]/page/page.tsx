import { requireChapterAdmin } from "@/lib/admin";
import { updateChapterPageAction } from "@/app/actions/admin";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, Textarea } from "@/components/ui";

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
