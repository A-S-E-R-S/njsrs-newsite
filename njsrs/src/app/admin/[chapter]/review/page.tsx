import Link from "next/link";
import { all } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/admin";
import { clearDocumentAction, reviewDocumentAction, unlockDocumentAction } from "@/app/actions/documents-review";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import DocumentPreview from "@/components/documents/DocumentPreview";
import { Card, Select, Field, Input, Textarea, StatusBadge, secondaryButtonClass } from "@/components/ui";
import SoaReviewModal from "@/components/admin/SoaReviewModal";

type Props = { params: Promise<{ chapter: string }>; searchParams: Promise<{ status?: string; q?: string }> };

function formatUpdatedAt(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "Not available";
  const raw = String(value);
  const date = new Date(/^\d+$/.test(raw) ? Number(raw) * 1000 : `${raw.replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }) + " ET";
}

export default async function ReviewQueuePage({ params, searchParams }: Props) {
  const { chapter: slug } = await params;
  await requireChapterAdmin(slug);
  const filters = await searchParams;
  const status = filters.status ?? "needs_review";
  const q = (filters.q ?? "").trim();
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const documentRows = await all<{ id: string; kind: "document"; name: string; status: string; first_name: string; last_name: string; email: string; registration_id: string | null; registration_status: string | null; original_name: string; content_type: string; source_url: string | null; review_notes: string | null; student_comment: string | null; requirement_id: string; updated_at: string }>(
    `SELECT d.id, 'document' AS kind, dr.name, d.status, u.first_name, u.last_name, u.email, d.registration_id, r.status AS registration_status, d.requirement_id, d.original_name, d.content_type, d.source_url, d.review_notes, d.student_comment, d.updated_at
     FROM documents d JOIN document_requirements dr ON dr.id = d.requirement_id JOIN users u ON u.id = d.user_id LEFT JOIN registrations r ON r.id = d.registration_id
     WHERE d.chapter_slug = ? AND d.status != 'superseded'`, slug
  ).catch(() => []);
  const soaRows = await all<{ id: string; kind: "soa"; name: string; status: string; first_name: string; last_name: string; email: string; registration_id: string; updated_at: string; student_contribution: string | null; outside_assistance: string | null; ai_disclosure: string | null; mentor_involved: number; mentor_contribution: string | null; safety_ethics: string | null; review_notes: string | null }>(
    `SELECT r.id, 'soa' AS kind, 'Statement of Outside Assistance' AS name, COALESCE(r.soa_review_status, 'pending') AS status,
            u.first_name, u.last_name, u.email, r.id AS registration_id, COALESCE(r.soa_reviewed_at, r.updated_at) AS updated_at,
            r.soa_student_contribution AS student_contribution, r.soa_outside_assistance AS outside_assistance,
            r.soa_ai_disclosure AS ai_disclosure, COALESCE(r.soa_mentor_involved, 0) AS mentor_involved,
            r.soa_mentor_contribution AS mentor_contribution, r.soa_safety_ethics AS safety_ethics, r.soa_review_notes AS review_notes
     FROM registrations r JOIN users u ON u.id = r.user_id
     WHERE r.chapter_slug = ? AND r.role = 'student' AND r.soa_completed_at IS NOT NULL`, slug
  ).catch(() => []);
  const previousVersions = await all<{ id: string; registration_id: string; requirement_id: string; name: string; original_name: string; content_type: string; source_url: string | null; review_notes: string | null; first_name: string; last_name: string; updated_at: string }>(
    `SELECT d.id, d.registration_id, d.requirement_id, dr.name, d.original_name, d.content_type, d.source_url, d.review_notes, u.first_name, u.last_name, d.updated_at
     FROM documents d JOIN document_requirements dr ON dr.id = d.requirement_id JOIN users u ON u.id = d.user_id
     WHERE d.chapter_slug = ? AND d.status = 'superseded' ORDER BY d.updated_at DESC LIMIT 100`, slug
  ).catch(() => []);
  const rows = [...documentRows, ...soaRows].filter((row) => {
    const normalizedRowStatus = String(row.status ?? "").toLowerCase();
    const normalizedFilterStatus = status.toLowerCase();
    const statusMatch = normalizedFilterStatus === "all" || (normalizedFilterStatus === "needs_review" && (row.kind === "soa" ? ["pending", "under_review", "needs_revision"].includes(normalizedRowStatus) : ["submitted", "under_review", "needs_revision"].includes(normalizedRowStatus))) || normalizedRowStatus === normalizedFilterStatus;
    const searchMatch = !q || `${row.first_name} ${row.last_name} ${row.email} ${row.name}`.toLowerCase().includes(q.toLowerCase());
    return statusMatch && searchMatch;
  }).sort((a, b) => String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? "")));
  return (
    <div className="space-y-6">
      <Card title="Review queue">
        <p className="mb-5 text-sm font-light">One place to find uploaded documents and completed SOAs that need attention. SOAs open in a privacy-safe review modal.</p>
        <form className="grid gap-4 border-2 border-brand-pale bg-strip p-4 sm:grid-cols-[180px_1fr_auto]" method="get">
          <Field label="Show"><Select name="status" defaultValue={status}><option value="needs_review">Needs review</option><option value="submitted">Submitted</option><option value="under_review">Under review</option><option value="needs_revision">Returned</option><option value="accepted">Accepted</option><option value="all">All submissions</option></Select></Field>
          <Field label="Search"><Input name="q" defaultValue={q} placeholder="Student, email, or document" /></Field>
          <button className="self-end bg-brand px-4 py-2 font-medium text-white" type="submit">Filter</button>
        </form>
        <div className="mt-5 space-y-3">
          {rows.length === 0 ? <p className="text-sm font-light">Nothing matches this filter.</p> : rows.map((row) => (
            <div key={row.id} className="border-2 border-brand-pale p-4">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-medium">{row.name}</p><p className="text-sm font-light">{row.first_name} {row.last_name} · {row.email}</p><p className="mt-1 text-xs text-ink-soft">Last updated: {formatUpdatedAt(row.updated_at)}</p>{row.kind === "document" && row.student_comment && <p className="mt-2 border-l-4 border-brand-pale px-3 py-2 text-sm"><strong className="font-medium">Student&apos;s note:</strong> {row.student_comment}</p>}</div><StatusBadge status={String(row.status ?? "").toLowerCase() === "pending" ? "needs review" : String(row.status ?? "unknown").replace("_", " ")} /></div>
              <div className="mt-3 flex flex-wrap items-center gap-3">{row.kind === "soa" ? <SoaReviewModal chapter={slug} id={row.registration_id} status={row.status} studentContribution={row.student_contribution} outsideAssistance={row.outside_assistance} aiDisclosure={row.ai_disclosure} mentorInvolved={row.mentor_involved} mentorContribution={row.mentor_contribution} safetyEthics={row.safety_ethics} reviewNotes={row.review_notes} /> : <><DocumentPreview id={row.id} name={row.original_name} contentType={row.content_type} />{row.source_url && <a href={row.source_url} target="_blank" rel="noreferrer" className="text-sm font-medium text-brand underline">Open Google Slides</a>}{(!row.registration_id || row.registration_status === "withdrawn" || row.registration_status === "rejected") && <ActionForm action={clearDocumentAction}><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={row.id} /><SubmitButton className="border-2 border-red-700 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-700 hover:text-white" confirm="Clear this document permanently from the database and file storage?">Clear document</SubmitButton></ActionForm>}<ActionForm action={reviewDocumentAction} className="flex flex-wrap items-end gap-3"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={row.id} /><Field label="Decision"><Select name="status" defaultValue={String(row.status ?? "").toLowerCase().replace(" ", "_")}><option value="under_review">Under review</option><option value="needs_revision">Needs changes</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option></Select></Field><Field label="Feedback" hint="Required when returning"><Textarea name="reviewNotes" defaultValue={row.review_notes ?? ""} rows={2} /></Field><SubmitButton className={secondaryButtonClass}>Save review</SubmitButton></ActionForm><ActionForm action={unlockDocumentAction}><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={row.id} /><SubmitButton className="border-2 border-amber-600 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50" confirm="Unlock only this document requirement for one student correction? Other requirements will remain locked.">Unlock</SubmitButton></ActionForm></>}</div>
            </div>
          ))}
        </div>
      </Card>
      {previousVersions.length > 0 && <Card title="Previous document versions">
        <p className="mb-4 text-sm font-light">Only the newest previous version is retained for each requirement. These files are private and available to administrators for comparison.</p>
        <div className="space-y-3">{previousVersions.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand-pale p-3"><div><p className="font-medium">{item.name}</p><p className="text-sm font-light">{item.first_name} {item.last_name} · {item.original_name}</p><p className="text-xs text-ink-soft">Retained version · {formatUpdatedAt(item.updated_at)}</p></div><DocumentPreview id={item.id} name={item.original_name} contentType={item.content_type} /></div>)}</div>
      </Card>}
      <Card title="Registration approvals">
        <p className="text-sm font-light">Pending SRA, judge, and student registrations are grouped in the People &amp; registration tabs so approvals, notes, and account details stay together.</p>
        <div className="mt-4 flex flex-wrap gap-4 text-sm"><Link href={`/admin/${slug}/sras?status=pending`} className="text-brand underline">Pending SRAs</Link><Link href={`/admin/${slug}/judges?status=pending`} className="text-brand underline">Pending judges</Link><Link href={`/admin/${slug}/students?status=pending`} className="text-brand underline">Pending students</Link></div>
      </Card>
    </div>
  );
}
