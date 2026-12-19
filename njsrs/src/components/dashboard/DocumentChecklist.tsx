import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Alert, Card } from "@/components/ui";
import { uploadDocumentAction } from "@/app/actions/documents";
import { documentStatus, formatBytes, type DocumentRequirement, type DocumentRow } from "@/lib/documents";

export default function DocumentChecklist({
  chapterSlug,
  requirements,
  documents,
}: {
  chapterSlug: string;
  requirements: DocumentRequirement[];
  documents: DocumentRow[];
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
              {matchingDocuments.length > 0 && <div className="mt-3 space-y-1">{matchingDocuments.map((item) => item.source_url ? <a key={item.id} href={item.source_url} target="_blank" rel="noreferrer" className="block text-sm text-brand underline">Open submitted Google Slides link</a> : <div key={item.id} className="flex flex-wrap items-center gap-3"><span className="text-xs font-light">{item.original_name}</span><a href={`/api/documents/${item.id}`} target="_blank" rel="noreferrer" className="border-2 border-brand bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-dark">Preview</a><a href={`/api/documents/${item.id}?download=1`} className="text-xs text-brand underline">Download</a></div>)}</div>}
              {document?.review_notes && <p className="mt-3 border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-sm"><strong className="font-medium">Admin feedback:</strong> {document.review_notes}</p>}
              {(!document || document.status === "needs_revision" || document.status === "rejected" || matchingDocuments.length < requirement.max_files) && (
                <ActionForm action={uploadDocumentAction} className="mt-4 flex flex-wrap items-end gap-3" resetOnSuccess>
                  <input type="hidden" name="chapter" value={chapterSlug} />
                  <input type="hidden" name="requirementId" value={requirement.id} />
                  {requirement.input_type === "link" ? <label className="min-w-0 flex-1 text-sm font-medium">Google Slides link
                    <input name="sourceUrl" type="url" placeholder="https://docs.google.com/presentation/..." required className="mt-2 block w-full border-2 border-brand-pale px-3 py-2 text-sm" />
                  </label> : <label className="min-w-0 flex-1 text-sm font-medium">Choose file
                    <input name="file" type="file" multiple={requirement.max_files > 1} accept={accept} required={!!requirement.required && !document} className="mt-2 block w-full text-sm file:mr-3 file:border-0 file:bg-brand file:px-4 file:py-2 file:font-medium file:text-white hover:file:bg-brand-dark" />
                  </label>}
                  {document && <label className="min-w-0 flex-1 text-sm font-medium">What I changed
                    <textarea name="studentComment" rows={2} required className="mt-2 block w-full border-2 border-brand-pale px-3 py-2 text-sm" placeholder="Explain what you fixed." />
                  </label>}
                  <SubmitButton className="px-4 py-2" pendingText="Uploading...">Upload</SubmitButton>
                </ActionForm>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
