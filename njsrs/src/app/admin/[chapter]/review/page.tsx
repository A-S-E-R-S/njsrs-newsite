import Link from "next/link";
import { all } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/admin";
import { Card, Select, Field, Input, StatusBadge } from "@/components/ui";

type Props = { params: Promise<{ chapter: string }>; searchParams: Promise<{ status?: string; q?: string }> };

export default async function ReviewQueuePage({ params, searchParams }: Props) {
  const { chapter: slug } = await params;
  await requireChapterAdmin(slug);
  const filters = await searchParams;
  const status = filters.status ?? "needs_review";
  const q = (filters.q ?? "").trim();
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const rows = await all<{ id: string; kind: string; name: string; status: string; first_name: string; last_name: string; email: string; registration_id: string }>(
    `SELECT d.id, 'document' AS kind, dr.name, d.status, u.first_name, u.last_name, u.email, d.registration_id
     FROM documents d JOIN document_requirements dr ON dr.id = d.requirement_id JOIN users u ON u.id = d.user_id
     WHERE d.chapter_slug = ? AND d.status != 'superseded'
       AND (? = 'all' OR (? = 'needs_review' AND d.status IN ('submitted','under_review','needs_revision')) OR d.status = ?)
       AND (? = '' OR u.first_name || ' ' || u.last_name LIKE ? OR u.email LIKE ? OR dr.name LIKE ?)
     ORDER BY d.updated_at DESC`, slug, status, status, status, q, like, like, like
  ).catch(() => []);
  return (
    <div className="space-y-6">
      <Card title="Review queue">
        <p className="mb-5 text-sm font-light">One place to find registrations and documents that need attention. Open a record for the full review and feedback workflow.</p>
        <form className="grid gap-4 border-2 border-brand-pale bg-strip p-4 sm:grid-cols-[180px_1fr_auto]" method="get">
          <Field label="Show"><Select name="status" defaultValue={status}><option value="needs_review">Needs review</option><option value="submitted">Submitted</option><option value="under_review">Under review</option><option value="needs_revision">Returned</option><option value="accepted">Accepted</option><option value="all">All documents</option></Select></Field>
          <Field label="Search"><Input name="q" defaultValue={q} placeholder="Student, email, or document" /></Field>
          <button className="self-end bg-brand px-4 py-2 font-medium text-white" type="submit">Filter</button>
        </form>
        <div className="mt-5 space-y-3">
          {rows.length === 0 ? <p className="text-sm font-light">Nothing matches this filter.</p> : rows.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand-pale p-4">
              <div><p className="font-medium">{row.name}</p><p className="text-sm font-light">{row.first_name} {row.last_name} · {row.email}</p></div>
              <div className="flex items-center gap-3"><StatusBadge status={row.status} /><Link href={`/admin/${slug}/documents#${row.id}`} className="text-sm font-medium text-brand underline">Open review</Link></div>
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
