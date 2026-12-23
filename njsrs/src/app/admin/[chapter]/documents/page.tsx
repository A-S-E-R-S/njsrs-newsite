import { requireChapterAdmin } from "@/lib/admin";
import { all } from "@/lib/db";
import { DocumentRequirement } from "@/lib/documents";
import { queueMasterPresentationsAction, saveCorrectedMasterPresentationLinkAction, saveDocumentRequirementAction, deleteDocumentRequirementAction } from "@/app/actions/documents-admin";
import { reviewDocumentAction, unlockDocumentAction } from "@/app/actions/documents-review";
import ActionForm from "@/components/ActionForm";
import InlineAction from "@/components/InlineAction";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, Select, Textarea, dangerButtonClass, secondaryButtonClass } from "@/components/ui";
import DocumentPreview from "@/components/documents/DocumentPreview";
import DocumentVersionCompare from "@/components/admin/DocumentVersionCompare";

export default async function DocumentsAdminPage({ params }: { params: Promise<{ chapter: string }> }) {
  const { chapter: slug } = await params;
  const { chapter } = await requireChapterAdmin(slug);
  const requirements = await all<DocumentRequirement>("SELECT * FROM document_requirements WHERE chapter_slug = ? AND active = 1 ORDER BY sort_order, name", slug).catch(() => []);
  const projectCategories = await all<{ category: string }>("SELECT DISTINCT COALESCE(focus_other, focus, '') AS category FROM projects WHERE chapter_slug = ? AND category IS NOT NULL AND category != '' ORDER BY category", slug).catch(() => []);
  const categories = Array.from(new Set([...(chapter?.categories ?? []), ...projectCategories.map((item) => item.category).filter(Boolean)]));
  const masterPresentations = await all<{ id: string; category: string; status: string; source_count: number; corrected_source_url: string | null; updated_at: string }>("SELECT id, category, status, source_count, corrected_source_url, updated_at FROM master_presentations WHERE chapter_slug = ? ORDER BY category", slug).catch(() => []);
  const reviewQueue = await all<{ id: string; requirement_id: string; registration_id: string; name: string; original_name: string; content_type: string; source_url: string | null; status: string; review_notes: string; student_comment: string; first_name: string; last_name: string; email: string; updated_at: string }>(
    `SELECT d.id, d.requirement_id, d.registration_id, dr.name, d.original_name, d.content_type, d.source_url, d.status, d.review_notes, d.student_comment, d.updated_at, u.first_name, u.last_name, u.email
     FROM documents d JOIN document_requirements dr ON dr.id = d.requirement_id JOIN users u ON u.id = d.user_id
     WHERE d.chapter_slug = ? AND d.status NOT IN ('accepted','superseded') ORDER BY d.updated_at DESC`, slug
  ).catch(() => []);
  const previousVersions = await all<{ id: string; registration_id: string; requirement_id: string; name: string; original_name: string; content_type: string; source_url: string | null; review_notes: string; first_name: string; last_name: string; updated_at: string }>(
    `SELECT d.id, d.registration_id, d.requirement_id, dr.name, d.original_name, d.content_type, d.source_url, d.review_notes, u.first_name, u.last_name, d.updated_at
     FROM documents d JOIN document_requirements dr ON dr.id = d.requirement_id JOIN users u ON u.id = d.user_id
     WHERE d.chapter_slug = ? AND d.status = 'superseded'
     ORDER BY d.updated_at DESC LIMIT 100`, slug
  ).catch(() => []);
  return (
    <div className="space-y-6">
      <Card title={`Review queue (${reviewQueue.length})`}>
        <p className="mb-5 text-sm font-light">Review student files and Google Slides links here. Returning a document requires feedback so the student knows exactly what to fix.</p>
        {reviewQueue.length === 0 ? <p className="text-sm font-light">Nothing is waiting for review.</p> : <div className="space-y-5">{reviewQueue.map((item) => { const previous = previousVersions.find((version) => version.registration_id === item.registration_id && version.requirement_id === item.requirement_id); return <div key={item.id} className="border-2 border-brand-pale p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-medium">{item.name}</p><p className="text-sm font-light">{item.first_name} {item.last_name} · {item.email}</p><p className="mt-1 text-xs text-ink-soft">Last updated: <Timestamp value={item.updated_at} /> ET</p><div className="mt-2 flex flex-wrap items-center gap-3">{item.source_url ? <a href={item.source_url} target="_blank" rel="noreferrer" className="text-sm text-brand underline">Open Google Slides link</a> : <div><span className="text-xs text-ink-soft">{item.original_name}</span><DocumentPreview id={item.id} name={item.original_name} contentType={item.content_type} /></div>}{previous && <DocumentVersionCompare current={{ id: item.id, name: item.original_name, contentType: item.content_type, sourceUrl: item.source_url }} previous={{ id: previous.id, name: previous.original_name, contentType: previous.content_type, sourceUrl: previous.source_url }} returnReason={previous.review_notes} studentNote={item.student_comment} />}</div>{item.student_comment && <p className="mt-2 border-l-4 border-brand-pale px-3 py-2 text-sm"><strong className="font-medium">Student&apos;s note:</strong> {item.student_comment}</p>}</div><span className="text-xs font-medium uppercase text-brand">{item.status?.replace("_", " ") ?? "unknown"}</span></div>
          <ActionForm action={reviewDocumentAction} className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto]"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={item.id} /><Field label="Decision"><Select name="status" defaultValue={item.status}><option value="under_review">Under review</option><option value="needs_revision">Needs changes</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option></Select></Field><Field label="Feedback" hint="Required for Needs changes or Rejected"><Textarea name="reviewNotes" defaultValue={item.review_notes} rows={2} /></Field><div className="flex items-end gap-2"><SubmitButton className={secondaryButtonClass}>Save review</SubmitButton></div></ActionForm>
          <ActionForm action={unlockDocumentAction} className="mt-3"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={item.id} /><SubmitButton className="border-2 border-amber-600 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50" confirm="Unlock only this document requirement for one student correction? Other requirements will remain locked.">Unlock this item for correction</SubmitButton></ActionForm>
        </div>})}</div>}
        <div className="mt-6 border-t-2 border-brand-pale pt-5"><p className="font-medium">Finalist master presentation</p><p className="mt-1 text-sm font-light">Approved finalist presentations can be prepared for one combined event deck after review. Admins will make final formatting adjustments manually.</p><button type="button" disabled className="mt-3 cursor-not-allowed border-2 border-brand-pale px-4 py-2 text-sm font-medium text-ink-soft">Create master presentation (work in progress)</button></div>
      </Card>
      {previousVersions.length > 0 && <Card title="Previous versions retained for audit">
        <p className="mb-4 text-sm font-light">Only the newest previous version is retained for each requirement. These files are private and available to administrators if a replacement needs to be compared.</p>
        <div className="space-y-3">{previousVersions.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand-pale p-3"><div><p className="font-medium">{item.name}</p><p className="text-sm font-light">{item.first_name} {item.last_name} · {item.original_name}</p><p className="text-xs text-ink-soft">Retained version · <Timestamp value={item.updated_at} /> ET</p></div><DocumentPreview id={item.id} name={item.original_name} contentType={item.content_type} /></div>)}</div>
      </Card>}
      <Card title="Category master presentations">
        <p className="mb-4 text-sm font-light">Queue one placeholder job per category after finalist Google Slides links are accepted. The Google Slides combiner is work in progress; it will not fabricate a deck. After the future integration or your own manual work, edit the corrected master directly in Google Slides and save its link here. Keep sharing set to Anyone with the link can view.</p>
        <ActionForm action={queueMasterPresentationsAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="chapter" value={slug} />
          <Field label="Category"><Select name="category" defaultValue="__ALL__"><option value="__ALL__">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</Select></Field>
          <SubmitButton confirm="Queue master-presentation preparation for the selected categories? Existing uploaded decks will be preserved.">Queue category deck jobs</SubmitButton>
        </ActionForm>
        <div className="mt-5 space-y-4">
          {masterPresentations.length === 0 ? <p className="text-sm font-light">No category jobs have been queued yet.</p> : masterPresentations.map((master) => <div key={master.id} className="border-2 border-brand-pale p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">{master.category}</h3><p className="mt-1 text-sm font-light">{master.source_count} accepted finalist Slides link{master.source_count === 1 ? "" : "s"} found · Updated {master.updated_at}</p></div><span className={`text-sm font-medium ${master.status === "uploaded" ? "text-green-700" : "text-amber-700"}`}>{master.status === "uploaded" ? "Uploaded for manual review" : "Queued · work in progress"}</span></div>
            {master.corrected_source_url && <p className="mt-2 text-sm">Current corrected deck: <a className="break-all text-brand underline" href={master.corrected_source_url} target="_blank" rel="noreferrer">Open Google Slides</a></p>}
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

function Timestamp({ value }: { value: string | number | null | undefined }) {
  if (value === null || value === undefined || value === "") return <>Not available</>;
  const raw = String(value);
  const date = new Date(/^\d+$/.test(raw) ? Number(raw) * 1000 : `${raw.replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return <>Not available</>;
  return <>{date.toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" })}</>;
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
