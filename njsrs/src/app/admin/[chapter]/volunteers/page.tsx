import { requireChapterAdmin } from "@/lib/admin";
import { listVolunteers } from "@/lib/volunteers";
import { addVolunteerAction, removeVolunteerAction } from "@/app/actions/volunteers";
import ActionForm from "@/components/ActionForm";
import InlineAction from "@/components/InlineAction";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, dangerButtonClass } from "@/components/ui";

type Props = { params: Promise<{ chapter: string }> };

export default async function VolunteersAdminPage({ params }: Props) {
  const { chapter: slug } = await params;
  await requireChapterAdmin(slug);
  const volunteers = await listVolunteers(slug);
  return <div className="space-y-6">
    <Card title="Add fair-day volunteer"><p className="mb-4 text-sm font-light">Volunteers receive a separate login with access only to participant logistics check-in and check-out. They cannot open the admin panel, judging, documents, proctor controls, or registration records.</p><ActionForm action={addVolunteerAction} className="grid gap-4 sm:grid-cols-3" resetOnSuccess><input type="hidden" name="chapter" value={slug} /><Field label="First name" required><Input name="firstName" required /></Field><Field label="Last name" required><Input name="lastName" required /></Field><Field label="Email" required><Input name="email" type="email" required /></Field><div className="sm:col-span-3"><SubmitButton>Add volunteer and send login link</SubmitButton></div></ActionForm></Card>
    <Card title="Fair-day volunteers">{volunteers.length === 0 ? <p className="text-sm font-light">No volunteers have been added.</p> : <div className="space-y-3">{volunteers.map((volunteer) => <div key={volunteer.id} className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand-pale p-4"><div><p className="font-medium">{volunteer.first_name} {volunteer.last_name}</p><p className="text-sm font-light">{volunteer.email} · <span className="capitalize">{volunteer.status}</span></p></div>{volunteer.status === "active" && <InlineAction action={removeVolunteerAction} fields={{ chapter: slug, volunteerId: volunteer.id }} label="Remove access" className={dangerButtonClass} confirm="Remove this fair-day volunteer's access?" />}</div>)}</div>}</Card>
  </div>;
}
