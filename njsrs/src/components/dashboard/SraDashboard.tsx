import type { User } from "@/lib/auth";
import type { Chapter } from "@/lib/chapters";
import { first, parseJSON } from "@/lib/db";
import {
  getSchoolSras,
  getStudentsAtSchool,
  type RegistrationRow,
  type SraData,
  type StudentData,
} from "@/lib/registrations";
import {
  sraSetSchoolPaymentAction,
  sraSetStudentStatusAction,
  updateSraTitleAction,
  withdrawAction,
} from "@/app/actions/dashboard";
import ActionForm from "@/components/ActionForm";
import ChaperoneForm from "@/components/dashboard/ChaperoneForm";
import InlineAction from "@/components/InlineAction";
import SubmitButton from "@/components/SubmitButton";
import { Alert, Card, Field, Input, StatusBadge, dangerButtonClass, secondaryButtonClass, smallButtonClass } from "@/components/ui";
import { EVENT_DEFAULT_ISO, SCHOOL_PROJECT_LIMIT } from "@/lib/event";
import DeadlineNotice from "@/components/dashboard/DeadlineNotice";
import { documentProgressForRegistrations, documentStatusForRegistrations } from "@/lib/documents";
import { listSignatureArtifactsForRegistrations } from "@/lib/signatures";
import { formatSignatureTimestamp } from "@/lib/signature-format";
import DocumentPreview from "@/components/documents/DocumentPreview";

export default async function SraDashboard({
  user,
  reg,
  chapter,
}: {
  user: User;
  reg: RegistrationRow;
  chapter: Chapter;
}) {
  const data = parseJSON<SraData>(reg.data, { title: "" });
  const [school, students, sras] = await Promise.all([
    reg.school_id ? first<{ name: string; town: string; payment_received: number }>("SELECT name, town, payment_received FROM schools WHERE id = ?", reg.school_id) : null,
    reg.school_id && reg.status === "approved" ? getStudentsAtSchool(reg.school_id, reg.id) : Promise.resolve([]),
    reg.school_id ? getSchoolSras(reg.school_id) : Promise.resolve([]),
  ]);
  // Contact details of other SRAs are only shown once this SRA is approved.
  const coSras = reg.status === "approved" ? sras.filter((s) => s.user_id !== user.id) : [];
  const order = { pending: 0, approved: 1, rejected: 2, withdrawn: 3 };
  const sorted = [...students].sort((a, b) => order[a.status] - order[b.status]);
  const documentStatuses = await documentStatusForRegistrations(students.map((student) => student.registration_id));
  const documentProgress = await documentProgressForRegistrations(students.map((student) => student.registration_id));
  const signatureArtifacts = await listSignatureArtifactsForRegistrations(students.map((student) => student.registration_id));
  const signatureTime = (registrationId: string, role: "student" | "parent" | "teacher" | "mentor") => {
    const item = signatureArtifacts.find((artifact) => artifact.registration_id === registrationId && artifact.purpose === "soa" && artifact.signer_role === role);
    if (!item) return null;
    return formatSignatureTimestamp(item.signed_at);
  };
  const counts = {
    total: students.filter((s) => s.status !== "withdrawn").length,
    pending: students.filter((s) => s.status === "pending").length,
    approved: students.filter((s) => s.status === "approved").length,
    missingSoa: students.filter((s) => s.status !== "withdrawn" && !s.soa_completed_at).length,
  };
  const missingDocuments = students.filter((s) => (documentStatuses[s.registration_id]?.submitted ?? 0) < (documentStatuses[s.registration_id]?.required ?? 0)).length;
  const activeStudentCount = students.filter((student) => student.status !== "withdrawn" && student.status !== "rejected").length;
  const feePerStudent = Number((chapter.studentFee ?? "").replace(/[^0-9.]/g, "")) || 0;
  const requiredFee = feePerStudent * activeStudentCount;

  return (
    <>
      <DeadlineNotice deadlines={[
        { label: "Internal school review", date: chapter.internalReviewDeadline ?? EVENT_DEFAULT_ISO.internalReview, detail: "Review every project and required item before the firm deadline." },
        { label: "School project selection", date: chapter.registrationDeadline ?? EVENT_DEFAULT_ISO.registration, detail: "Finalize the school list of up to 15 projects." },
        { label: "School payment", date: chapter.paymentDeadline ?? EVENT_DEFAULT_ISO.payment, detail: "The SRA manages one payment for the school." },
        { label: "Fair participants announced", date: chapter.finalistSelectionDate ?? EVENT_DEFAULT_ISO.finalistSelection, detail: "Students selected for the fair receive final presentation instructions." },
        { label: "Finalist Google Slides", date: chapter.presentationDeadline ?? chapter.eventDate ?? EVENT_DEFAULT_ISO.fair, detail: "Selected students submit their view-only Google Slides links." },
        { label: "NJSRS fair", date: chapter.eventDate ?? EVENT_DEFAULT_ISO.fair, detail: "Fair day at Millburn High School." },
      ]} />
      {reg.status === "pending" && (
        <Alert tone="warning">
          <strong className="font-medium">Awaiting NJSRS administrator approval.</strong> The NJSRS team will review your
          registration. You&apos;ll get an email once your account is approved, and then you can manage your
          students here. Students from your school can already register in the meantime.
        </Alert>
      )}
      {reg.status === "rejected" && (
        <Alert tone="error">Your SRA registration was not approved. Please contact the NJSRS team for details.</Alert>
      )}
      {reg.status === "withdrawn" && <Alert tone="info">You withdrew this registration.</Alert>}

      <Card title="Your school">
        <p className="text-lg font-bold">
          {school?.name}
          {school?.town ? <span className="font-light"> ({school.town})</span> : null}
        </p>
        {coSras.length > 0 && (
          <p className="mt-2 text-sm font-light">
            Other SRAs at your school:{" "}
            {coSras.map((s, i) => (
              <span key={s.registration_id}>
                {i > 0 && ", "}
                {s.first_name} {s.last_name} ({s.email})
              </span>
            ))}
          </p>
        )}
        <ActionForm action={updateSraTitleAction} className="mt-5 flex flex-wrap items-end gap-3">
          <input type="hidden" name="chapter" value={chapter.slug} />
          <Field label="Your title" className="min-w-[240px] flex-1">
            <Input name="title" defaultValue={data.title} required maxLength={120} />
          </Field>
          <SubmitButton className={secondaryButtonClass}>Save</SubmitButton>
        </ActionForm>
      </Card>

      {(reg.status === "approved" || reg.status === "pending") && (
        <Card title="School chaperone">
          <p className="mb-4 text-sm font-light">
            Designate the adult who will supervise all students from your school at the event.
          </p>
          {data.chaperone && (
            <p className="mb-4 border-l-4 border-green-700 bg-green-50 px-3 py-2 text-sm">
              Current chaperone: <strong className="font-medium">{data.chaperone.name}</strong> · {data.chaperone.email} ·{" "}
              {data.chaperone.phone}
            </p>
          )}
          <ChaperoneForm chapterSlug={chapter.slug} current={data.chaperone} sraPhone={user.phone} />
        </Card>
      )}

      {reg.status === "approved" && (
        <Card title={`Your students (${counts.total})`}>
          <p className="mb-4 text-sm font-light">
            Students can register once your school has an SRA. Every new student is provisional until you manually select them. Review the list, choose no more than {SCHOOL_PROJECT_LIMIT} projects by {chapter.registrationDeadline ? chapter.registrationDeadline : "the registration deadline"}, and mark entry fees{chapter.studentFee ? ` (${chapter.studentFee})` : ""} as received.
          </p>
          <Alert tone="info">Use <strong className="font-medium">Confirm</strong> only for projects your school is selecting. Students who remain provisional are waiting for your internal selection and should contact you with questions. NJSRS will use the selected list for the 15-project school limit.</Alert>
          <p className="mb-4 text-xs font-light text-ink-soft">For the Statement of Outside Assistance (SOA), students must obtain a parent/guardian and teacher/SRA signature. A separate research mentor is optional; when there is no separate mentor, the SRA certifies that portion as well.</p>
          {counts.total > SCHOOL_PROJECT_LIMIT && (
            <Alert tone="warning">
              This school currently has {counts.total} student registrations. Determine the {SCHOOL_PROJECT_LIMIT} projects to keep by {chapter.registrationDeadline ?? "the registration deadline"}; if it remains over the limit, the first {SCHOOL_PROJECT_LIMIT} will be retained for fair planning.
            </Alert>
          )}
          <div className="mb-5 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <span>
              <strong className="font-medium">{counts.pending}</strong> provisional / awaiting selection
            </span>
            <span>
              <strong className="font-medium">{counts.approved}</strong> selected
            </span>
            <span>
              <strong className="font-medium">{school?.payment_received ? "Paid" : "Unpaid"}</strong> school payment
            </span>
            <span className={counts.missingSoa ? "text-red-700" : ""}><strong className="font-medium">{counts.missingSoa}</strong> missing Statement of Outside Assistance (SOA)</span>
            <span className={missingDocuments ? "text-red-700" : ""}><strong className="font-medium">{missingDocuments}</strong> missing required files</span>
            <span className={counts.total > SCHOOL_PROJECT_LIMIT ? "text-red-700" : ""}><strong className="font-medium">{Math.max(0, counts.total - SCHOOL_PROJECT_LIMIT)}</strong> over the {SCHOOL_PROJECT_LIMIT}-student limit</span>
            <span className="text-ink-soft"><strong className="font-medium">{school?.payment_received ? 0 : 1}</strong> payment follow-up</span>
          </div>
          <div className="mb-5 border-2 border-brand-pale bg-strip p-4">
            <p className="font-medium">School payment</p>
            <p className="mt-1 text-sm font-light">Required fee: {chapter.studentFee || "configured student fee"} × {activeStudentCount} active student{activeStudentCount === 1 ? "" : "s"} = <strong className="font-medium">{requiredFee ? `$${requiredFee.toFixed(2)}` : "the configured total"}</strong>.</p>
            <p className="mt-1 text-xs font-light">Collect payment from your students and mark the school paid as one school-level record. If a student does not pay, remove that student before the deadline.</p>
            <ActionForm action={sraSetSchoolPaymentAction} className="mt-3 flex flex-wrap items-end gap-3">
              <input type="hidden" name="chapter" value={chapter.slug} /><input type="hidden" name="schoolId" value={reg.school_id ?? ""} /><input type="hidden" name="paid" value="1" />
              <Field label="Payment note" hint="Optional: record a check number, date, or other internal reference."><Input name="paymentNotes" maxLength={500} /></Field>
              <SubmitButton className={smallButtonClass}>Mark school paid</SubmitButton>
            </ActionForm>
          </div>
          {students.length === 0 ? (
            <p className="font-light">
              No students have registered yet. Share this link with them:{" "}
              <span className="break-all font-medium">njsrs.org/register/{chapter.slug}/student</span>
            </p>
          ) : (
            <div className="-mx-5 overflow-x-auto sm:-mx-6">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b-2 border-brand-pale text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th className="px-5 py-2 sm:px-6">Student</th>
                    <th className="px-3 py-2">Project</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Files</th>
                    <th className="px-3 py-2">Signatures</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((s) => {
                    const sd = parseJSON<StudentData>(s.data, { grade: "", shirtSize: "" });
                    const partner = s.is_team ? students.find((o) => o.project_id === s.project_id && o.user_id !== s.user_id) : null;
                    const base = { chapter: chapter.slug, registrationId: s.registration_id };
                    return (
                      <tr key={s.registration_id} className="border-b border-brand-pale align-top">
                        <td className="px-5 py-3 sm:px-6">
                          <span className="font-medium">
                            {s.first_name} {s.last_name}
                          </span>
                          <span className="block text-xs font-light">
                            Grade {sd.grade} · {s.email}
                          </span>
                          {!s.email_verified_at && (
                            <span className="block text-xs font-light text-amber-700">Email not verified yet</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-light">{s.project_title}</span>
                          {s.is_team ? (
                            <span className="block text-xs font-light text-ink-soft">
                              Team{partner ? ` with ${partner.first_name} ${partner.last_name}` : ""}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={s.status === "pending" ? "provisional" : s.status} />
                        </td>
                        <td className="px-3 py-3 text-xs">
                          {documentStatuses[s.registration_id] ? `${documentStatuses[s.registration_id].submitted}/${documentStatuses[s.registration_id].required} required` : "—"}
                          {documentProgress[s.registration_id]?.map((item) => <div key={item.name} className={`block ${item.required && !item.status ? "text-red-700" : "text-ink-soft"}`}>{item.name}: {item.status === "accepted" ? <>accepted {item.document_id && <DocumentPreview id={item.document_id} name={item.original_name ?? item.name} contentType={item.content_type} />}</> : item.status ? <>{item.status.replace("_", " ")} {item.document_id && <DocumentPreview id={item.document_id} name={item.original_name ?? item.name} contentType={item.content_type} />}</> : item.required ? "missing" : "optional"}</div>)}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          {(["student", "parent", "teacher", "mentor"] as const).map((role) => <span key={role} className="block"><strong className="capitalize">{role}:</strong> {role === "mentor" && !s.soa_mentor_involved ? "covered by SRA" : signatureTime(s.registration_id, role) ?? "missing"}</span>)}
                        </td>
                        <td className="space-x-2 space-y-1 px-3 py-3">
                          {s.status === "pending" && (
                            <InlineAction action={sraSetStudentStatusAction} fields={{ ...base, status: "approved" }} label="Select for school" />
                          )}
                          {s.status !== "withdrawn" && s.status !== "rejected" && (
                            <InlineAction
                              action={sraSetStudentStatusAction}
                              fields={{ ...base, status: "rejected" }}
                              label="Reject"
                              className={dangerButtonClass}
                              confirm={`Reject ${s.first_name} ${s.last_name}? They'll be notified by email.`}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {reg.status !== "withdrawn" && (
        <Card title="Withdraw">
          <ActionForm action={withdrawAction}>
            <input type="hidden" name="chapter" value={chapter.slug} />
            <SubmitButton
              className={dangerButtonClass}
              pendingText="Withdrawing..."
              confirm="Withdraw as SRA? Your students stay registered, but you'll lose access to manage them."
            >
              Withdraw as SRA
            </SubmitButton>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
