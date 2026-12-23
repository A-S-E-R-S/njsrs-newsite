import { requireChapterAdmin } from "@/lib/admin";
import { all } from "@/lib/db";
import { DocumentRequirement } from "@/lib/documents";
import { queueMasterPresentationsAction, runMasterPresentationAction, saveCorrectedMasterPresentationLinkAction, saveDocumentRequirementAction, deleteDocumentRequirementAction } from "@/app/actions/documents-admin";
import ActionForm from "@/components/ActionForm";
import InlineAction from "@/components/InlineAction";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, Select, Textarea, dangerButtonClass, secondaryButtonClass } from "@/components/ui";

export default async function DocumentsAdminPage({ params }: { params: Promise<{ chapter: string }> }) {
  const { chapter: slug } = await params;
  const { chapter } = await requireChapterAdmin(slug);
  const requirements = await all<DocumentRequirement>("SELECT * FROM document_requirements WHERE chapter_slug = ? AND active = 1 ORDER BY sort_order, name", slug).catch(() => []);
  const projectCategories = await all<{ category: string }>("SELECT DISTINCT COALESCE(focus_other, focus, '') AS category FROM projects WHERE chapter_slug = ? AND category IS NOT NULL AND category != '' ORDER BY category", slug).catch(() => []);
  const categories = Array.from(new Set([...(chapter?.categories ?? []), ...projectCategories.map((item) => item.category).filter(Boolean)]));
  const masterPresentations = await all<{ id: string; deck_type: string; category: string; status: string; source_count: number; progress: number; progress_message: string; error_message: string; google_presentation_url: string | null; corrected_source_url: string | null; updated_at: string }>("SELECT id, deck_type, category, status, source_count, progress, progress_message, error_message, google_presentation_url, corrected_source_url, updated_at FROM master_presentations WHERE chapter_slug = ? ORDER BY deck_type, category", slug).catch(() => []);
  return (
    <div className="space-y-6">
      <Card title="Master presentations">
        <p className="mb-4 text-sm font-light">Prepare one combined Google Slides deck for each oral category or one deck for the final round. Only accepted, viewable finalist links are included. Admins still make the final formatting adjustments in Google Slides.</p>
        <ActionForm action={queueMasterPresentationsAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="chapter" value={slug} />
          <Field label="Deck type"><Select name="deckType" defaultValue="category"><option value="category">Category presentation decks</option><option value="final">Final-round deck</option></Select></Field>
          <Field label="Category"><Select name="category" defaultValue="__ALL__"><option value="__ALL__">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</Select></Field>
          <SubmitButton confirm="Queue master-presentation preparation? Existing manually corrected decks will be preserved.">Queue deck jobs</SubmitButton>
        </ActionForm>
        <div className="mt-5 space-y-4">
          {masterPresentations.length === 0 ? <p className="text-sm font-light">No master presentation jobs have been queued yet.</p> : masterPresentations.map((master) => <div key={master.id} className="border-2 border-brand-pale p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">{master.deck_type === "final" ? "Final round" : master.category}</h3><p className="mt-1 text-xs uppercase text-ink-soft">{master.deck_type === "final" ? "Single final-round deck" : "Category deck"}</p><p className="mt-1 text-sm font-light">{master.source_count} accepted finalist Slides link{master.source_count === 1 ? "" : "s"} found · Updated {master.updated_at}</p></div><span className={`text-sm font-medium ${master.status === "ready" || master.status === "uploaded" ? "text-green-700" : master.status === "failed" ? "text-red-700" : "text-amber-700"}`}>{master.status === "uploaded" ? "Manual version saved" : master.status === "ready" ? "Generated · review in Google Slides" : master.status === "failed" ? "Failed" : master.status === "running" ? `Running · ${master.progress}%` : "Queued"}</span></div>
            {master.progress_message && <p className="mt-2 text-sm">{master.progress_message}</p>}
            {master.error_message && <p className="mt-2 border-l-4 border-red-700 bg-red-50 px-3 py-2 text-sm text-red-900">{master.error_message}</p>}
            {(master.google_presentation_url || master.corrected_source_url) && <p className="mt-2 text-sm">Current deck: <a className="break-all text-brand underline" href={master.corrected_source_url || master.google_presentation_url || "#"} target="_blank" rel="noreferrer">Open Google Slides</a></p>}
            <ActionForm action={runMasterPresentationAction} className="mt-4 inline-flex"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="masterId" value={master.id} /><SubmitButton className={secondaryButtonClass} disabled={master.status === "running"} confirm="Run the Google Slides combiner for this job now? It will use the current accepted links.">Run combiner</SubmitButton></ActionForm>
            <ActionForm action={saveCorrectedMasterPresentationLinkAction} className="mt-4 flex flex-wrap items-end gap-3" resetOnSuccess>
              <input type="hidden" name="chapter" value={slug} /><input type="hidden" name="masterId" value={master.id} />
              <Field label={master.status === "uploaded" ? "Replace corrected Google Slides link" : "Save corrected Google Slides link"} hint="Use a Google Slides presentation link · Anyone with the link can view"><Input name="sourceUrl" type="url" placeholder="https://docs.google.com/presentation/d/..." required /></Field>
              <SubmitButton confirm="Save this corrected Google Slides link for this category?">Save corrected link</SubmitButton>
            </ActionForm>
          </div>)}
        </div>
      </Card>
      <Card title="Required documents">
        <p className="mb-5 text-sm font-light">Control which files appear during registration. Files are stored privately in Cloudflare R2. Use 25 MB for presentations and a smaller limit for forms.</p>
        <div className="space-y-5">
          {requirements.map((item) => <RequirementForm key={item.id} slug={slug} item={item} />)}
        </div>
        <div className="mt-6 border-t-2 border-brand-pale pt-5"><h3 className="font-bold">Add requirement</h3><RequirementForm slug={slug} /></div>
      </Card>
    </div>
  );
}

function RequirementForm({ slug, item }: { slug: string; item?: DocumentRequirement }) {
  return <div className="border-2 border-brand-pale p-4">
    <ActionForm action={saveDocumentRequirementAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" resetOnSuccess={!item}>
      <input type="hidden" name="chapter" value={slug} />{item && <input type="hidden" name="id" value={item.id} />}
      <Field label="Name" required><Input name="name" defaultValue={item?.name} required maxLength={160} placeholder="Presentation file" /></Field>
      <Field label="Audience" required><Select name="role" defaultValue={item?.role ?? "student"}><option value="student">Students</option><option value="sra">SRAs</option><option value="judge">Judges</option></Select></Field>
      <Field label="Type"><Select name="kind" defaultValue={item?.kind ?? "other"}><option value="presentation">Presentation</option><option value="soa">SOA</option><option value="irb">IRB / approval</option><option value="other">Other</option></Select></Field>
      <Field label="When required"><Select name="stage" defaultValue={item?.stage ?? "registration"}><option value="registration">At registration</option><option value="finalist">After fair selection</option></Select></Field>
      <Field label="Submission method"><Select name="inputType" defaultValue={item?.input_type ?? "file"}><option value="file">File upload</option><option value="link">Google Slides link</option></Select></Field>
      <Field label="Per-file limit (MB)" required><Input name="maxMb" type="number" min="1" max="100" defaultValue={item ? Math.max(1, Math.round(item.max_bytes / 1024 / 1024)) : 25} required /></Field>
      <Field label="Max files"><Input name="maxFiles" type="number" min="1" max="20" defaultValue={item?.max_files ?? 1} /></Field>
      <Field label="Total limit (MB)" required><Input name="totalMb" type="number" min="1" max="250" defaultValue={item ? Math.max(1, Math.round(item.total_max_bytes / 1024 / 1024)) : 25} required /></Field>
      <Field label="Deadline"><Input name="deadline" type="date" defaultValue={item?.deadline ?? ""} /></Field>
      <Field label="File types" hint="Comma-separated extensions"><Input name="extensions" defaultValue={item?.allowed_extensions ?? "pdf,ppt,pptx"} /></Field>
      <Field label="Display order"><Input name="sortOrder" type="number" defaultValue={item?.sort_order ?? 0} min="0" /></Field>
      <Field label="Description" className="sm:col-span-2"><Textarea name="description" defaultValue={item?.description} rows={2} maxLength={1000} /></Field>
      <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" name="required" defaultChecked={!!item?.required || !item} className="accent-brand" /> Required</label>
      <div className="flex items-end gap-2"><SubmitButton className={secondaryButtonClass}>{item ? "Save" : "Add requirement"}</SubmitButton>{item && <InlineAction action={deleteDocumentRequirementAction} fields={{ chapter: slug, id: item.id }} label="Hide" className={dangerButtonClass} confirm="Hide this requirement from registration?" />}</div>
    </ActionForm>
  </div>;
}
