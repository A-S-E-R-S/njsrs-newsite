import { requireChapterAdmin } from "@/lib/admin";
import { all } from "@/lib/db";
import { updateSponsorInquiryAction } from "@/app/actions/sponsors";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Select, Textarea, smallButtonClass } from "@/components/ui";

type Props = { params: Promise<{ chapter: string }> };
type Inquiry = { id: string; name: string; email: string; organization: string; amount: string; support: string; message: string; status: string; admin_notes: string; created_at: string };

export default async function SponsorInquiriesPage({ params }: Props) {
  const { chapter: slug } = await params;
  await requireChapterAdmin(slug);
  const inquiries = await all<Inquiry>("SELECT id, name, email, organization, amount, support, message, status, admin_notes, created_at FROM sponsor_inquiries WHERE chapter_slug = ? ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'contacted' THEN 1 ELSE 2 END, created_at DESC", slug);
  return <Card title="Sponsor inquiries">
    <p className="mb-5 text-sm font-light">Review sponsorship requests, record follow-up notes, and mark each inquiry as new, contacted, or closed.</p>
    {inquiries.length === 0 ? <p className="text-sm font-light">No sponsorship inquiries yet.</p> : <div className="space-y-5">{inquiries.map((inquiry) => <div key={inquiry.id} className="border-2 border-brand-pale p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold">{inquiry.name}{inquiry.organization && ` · ${inquiry.organization}`}</h2><p className="text-sm"><a href={`mailto:${inquiry.email}`} className="text-brand underline">{inquiry.email}</a> · {inquiry.support || "General support"}{inquiry.amount && ` · ${inquiry.amount}`}</p><p className="mt-1 text-xs font-light">Received {inquiry.created_at}</p></div><span className="border border-brand-pale px-2 py-1 text-xs font-medium uppercase">{inquiry.status}</span></div><p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed">{inquiry.message}</p><ActionForm action={updateSponsorInquiryAction} className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto]"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={inquiry.id} /><Field label="Status"><Select name="status" defaultValue={inquiry.status}><option value="new">New</option><option value="contacted">Contacted</option><option value="closed">Closed</option></Select></Field><Field label="Admin notes" hint="Record follow-up details for the NJSRS team."><Textarea name="adminNotes" rows={2} defaultValue={inquiry.admin_notes} /></Field><div className="self-end"><SubmitButton className={smallButtonClass}>Save</SubmitButton></div></ActionForm></div>)}</div>}
  </Card>;
}
