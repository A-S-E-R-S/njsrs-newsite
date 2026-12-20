import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Alert, Card, buttonClass, Field } from "@/components/ui";
import { removeDocumentAction, uploadDocumentAction } from "@/app/actions/documents";
import { documentStatus, formatBytes, type DocumentRequirement, type DocumentRow } from "@/lib/documents";
import DocumentPreview from "@/components/documents/DocumentPreview";
import { isDatePastInEastern } from "@/lib/chapters";

export default function DocumentChecklist({
  chapterSlug,
  requirements,
  documents,
  unlockedRequirementIds = [],
}: {
  chapterSlug: string;
  requirements: DocumentRequirement[];
  documents: DocumentRow[];
  unlockedRequirementIds?: string[];
}) {
  if (!requirements.length) return null;
  return (
    <Card title="Required files">
      <Alert tone="info">
        Upload each file here. The status stays on this dashboard after submission, and an administrator can request a replacement if needed.
      </Alert>
      <div className="mt-5 space-y-4">
        {requirements.map((requirement) => {
          const matchingDocuments = documents.filter((item) => item.requirement_id === requirement.id);
          const document = matchingDocuments[matchingDocuments.length - 1];
          const deadlinePassed = isDatePastInEastern(requirement.deadline);
          const unlocked = unlockedRequirementIds.includes(requirement.id);
          const canEdit = !deadlinePassed || unlocked;
          const accept = requirement.allowed_extensions.split(",").map((ext) => `.${ext.trim()}`).join(",");
          return (
            <div key={requirement.id} className="border-2 border-brand-pale p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-medium">{requirement.name} {requirement.required ? <span className="text-red-700">*</span> : <span className="font-light text-ink-soft">(if applicable)</span>}</h3>
                  <p className="mt-1 text-sm font-light">{requirement.description}</p>
                  <p className="mt-1 text-xs text-ink-soft">{requirement.input_type === "link" ? "Google Slides link · Anyone with the link can view" : `${requirement.allowed_extensions.toUpperCase()} · limit ${formatBytes(requirement.max_bytes)}`}{requirement.deadline ? ` · due ${requirement.deadline}` : ""}</p>
                </div>
                {document && <span className={`border px-2 py-1 text-xs font-medium ${document.status === "accepted" ? "border-green-700 bg-green-50 text-green-900" : "border-brand-pale bg-strip text-brand"}`}>{documentStatus(document)}</span>}
              </div>
              {matchingDocuments.length > 0 && <div className="mt-3 space-y-2">{matchingDocuments.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-2">{item.source_url ? <a href={item.source_url} target="_blank" rel="noreferrer" className="text-sm text-brand underline">Open submitted Google Slides link</a> : <><span className="text-xs font-light">{item.original_name}</span><DocumentPreview id={item.id} name={item.original_name} contentType={item.content_type} /></>}<ActionForm action={removeDocumentAction} className="inline" resetOnSuccess><input type="hidden" name="chapter" value={chapterSlug} /><input type="hidden" name="id" value={item.id} /><SubmitButton className="border border-red-700 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50" pendingText="Removing..." disabled={!canEdit} confirm="Remove this uploaded item? You can upload the correct item again while editing is allowed.">Remove</SubmitButton></ActionForm></div>)}</div>}
              {document?.review_notes && <p className="mt-3 border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-sm"><strong className="font-medium">Admin feedback:</strong> {document.review_notes}</p>}
              {(!deadlinePassed || unlocked) && (!document || document.status === "needs_revision" || document.status === "rejected" || matchingDocuments.length < requirement.max_files) && (
                <ActionForm action={uploadDocumentAction} className="mt-4 flex flex-wrap items-end gap-3" resetOnSuccess>
                  <input type="hidden" name="chapter" value={chapterSlug} />
                  <input type="hidden" name="requirementId" value={requirement.id} />
                  {requirement.input_type === "link" ? <Field label="Google Slides link" hint="Nothing is submitted until you click the confirmation button. Use a view-only link: Anyone with the link can view.">
                    <input name="sourceUrl" type="url" required className="mt-2 block w-full border-2 border-brand-pale px-3 py-2 text-sm" />
                  </Field> : <label className="min-w-0 flex-1 text-sm font-medium">Choose files
                    <span className="mt-1 block text-xs font-light text-ink-soft">Selecting files only prepares them. Nothing is submitted until you click the confirmation button.</span>
                    <input name="file" type="file" multiple={requirement.max_files > 1} accept={accept} required={!!requirement.required && !document} className="mt-2 block w-full text-sm file:mr-3 file:border-0 file:bg-brand file:px-4 file:py-2 file:font-medium file:text-white hover:file:bg-brand-dark" />
                  </label>}
                  {document && <Field label="What I changed" hint="Briefly explain what you fixed for this resubmission."><textarea name="studentComment" rows={2} required className="mt-2 block w-full border-2 border-brand-pale px-3 py-2 text-sm" /></Field>}
                  <SubmitButton className={`${buttonClass} px-4 py-2`} pendingText="Saving...">{requirement.input_type === "link" ? "Confirm Google Slides link" : "Confirm file upload"}</SubmitButton>
                </ActionForm>
              )}
              {deadlinePassed && !unlocked && <p className="mt-4 text-xs font-medium text-ink-soft">Editing is closed for this item. An administrator must unlock it before it can be changed or removed.</p>}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
