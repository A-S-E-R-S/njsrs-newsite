import Link from "next/link";
import { all } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/admin";
import { Card, Select, Field, Input, StatusBadge } from "@/components/ui";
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
  const documentRows = await all<{ id: string; kind: "document"; name: string; status: string; first_name: string; last_name: string; email: string; registration_id: string; updated_at: string }>(
    `SELECT d.id, 'document' AS kind, dr.name, d.status, u.first_name, u.last_name, u.email, d.registration_id, d.updated_at
     FROM documents d JOIN document_requirements dr ON dr.id = d.requirement_id JOIN users u ON u.id = d.user_id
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
  const rows = [...documentRows, ...soaRows].filter((row) => {
    const statusMatch = status === "all" || (status === "needs_review" && (row.kind === "soa" ? ["pending", "under_review", "needs_revision"].includes(row.status) : ["submitted", "under_review", "needs_revision"].includes(row.status))) || row.status === status;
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
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand-pale p-4">
              <div><p className="font-medium">{row.name}</p><p className="text-sm font-light">{row.first_name} {row.last_name} · {row.email}</p><p className="mt-1 text-xs text-ink-soft">Last updated: {formatUpdatedAt(row.updated_at)}</p></div>
              <div className="flex items-center gap-3"><StatusBadge status={row.status === "pending" ? "needs review" : row.status} />{row.kind === "soa" ? <SoaReviewModal chapter={slug} id={row.registration_id} status={row.status} studentContribution={row.student_contribution} outsideAssistance={row.outside_assistance} aiDisclosure={row.ai_disclosure} mentorInvolved={row.mentor_involved} mentorContribution={row.mentor_contribution} safetyEthics={row.safety_ethics} reviewNotes={row.review_notes} /> : <Link href={`/admin/${slug}/documents#${row.id}`} className="text-sm font-medium text-brand underline">Open review</Link>}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Registration approvals">
        <p className="text-sm font-light">Pending SRA, judge, and student registrations are grouped in the People &amp; registration tabs so approvals, notes, and account details stay together.</p>
        <div className="mt-4 flex flex-wrap gap-4 text-sm"><Link href={`/admin/${slug}/sras?status=pending`} className="text-brand underline">Pending SRAs</Link><Link href={`/admin/${slug}/judges?status=pending`} className="text-brand underline">Pending judges</Link><Link href={`/admin/${slug}/students?status=pending`} className="text-brand underline">Pending students</Link></div>
      </Card>
    </div>
  );
}
