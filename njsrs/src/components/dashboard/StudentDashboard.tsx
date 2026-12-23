import type { User } from "@/lib/auth";
import { formatDate, isDatePastInEastern, type Chapter } from "@/lib/chapters";
import { parseJSON } from "@/lib/db";
import { listCategories } from "@/lib/categories";
import {
  focusLabel,
  getProject,
  getSchoolSras,
  getTeammates,
  type RegistrationRow,
  type StudentData,
} from "@/lib/registrations";
import { first } from "@/lib/db";
import { resendPartnerInviteAction, updateProjectAction, withdrawAction } from "@/app/actions/dashboard";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import ProjectFields from "@/components/register/ProjectFields";
import { Alert, Card, DefinitionList, StatusBadge, dangerButtonClass, smallButtonClass } from "@/components/ui";
import { EVENT_DEFAULT_ISO } from "@/lib/event";
import DeadlineNotice from "@/components/dashboard/DeadlineNotice";
import DocumentChecklist from "@/components/dashboard/DocumentChecklist";
import { listDocumentRequirements, listUserDocuments } from "@/lib/documents";
import { documentConditionApplies } from "@/lib/options";
import { listSignatureArtifacts, listSignatureRequests } from "@/lib/signatures";
import { getReleasedFeedbackReport } from "@/lib/feedback";
import StudentCompliancePanel, { PhotoReleasePanel } from "@/components/dashboard/StudentCompliancePanel";

const statusText = {
  pending:
    "Your registration is provisional. Your SRA must select it as one of your school’s projects before it can move forward. Check your school selection with your SRA.",
  approved: "Your SRA selected this project for your school’s list. This does not guarantee a place at the fair; preliminary judging selects the projects displayed.",
  rejected: "Your registration was not approved. Please contact your Science Research Advisor for more information.",
  withdrawn: "You withdrew this registration. To rejoin, register again while registration is open.",
};

export default async function StudentDashboard({
  user,
  reg,
  chapter,
}: {
  user: User;
  reg: RegistrationRow;
  chapter: Chapter;
}) {
  const categories = await listCategories(chapter.slug);
  const data = parseJSON<StudentData>(reg.data, { grade: "", shirtSize: "" });
  const [project, teammates, sras, school, requirements, documents, signatureRequests, signatureArtifacts, signatureContacts, documentUnlocks, feedbackReport] = await Promise.all([
    getProject(reg.project_id),
    reg.project_id ? getTeammates(reg.project_id, user.id) : Promise.resolve([]),
    reg.school_id ? getSchoolSras(reg.school_id) : Promise.resolve([]),
    reg.school_id ? first<{ name: string; town: string }>("SELECT name, town FROM schools WHERE id = ?", reg.school_id) : null,
    listDocumentRequirements(chapter.slug, "student", reg.fair_selected ? "all" : "registration"),
    listUserDocuments(user.id, chapter.slug),
    listSignatureRequests(reg.id).catch(() => []),
    listSignatureArtifacts(reg.id).catch(() => []),
    first<{ soa_student_signature: string | null; soa_student_contribution: string | null; soa_outside_assistance: string | null; soa_ai_disclosure: string | null; soa_safety_ethics: string | null; soa_parent_name: string | null; soa_parent_email: string | null; soa_teacher_name: string | null; soa_teacher_email: string | null; soa_mentor_name: string | null; soa_mentor_email: string | null; soa_mentor_contribution: string | null }>("SELECT soa_student_signature, soa_student_contribution, soa_outside_assistance, soa_ai_disclosure, soa_safety_ethics, soa_parent_name, soa_parent_email, soa_teacher_name, soa_teacher_email, soa_mentor_name, soa_mentor_email, soa_mentor_contribution FROM registrations WHERE id = ?", reg.id).catch(() => null),
    first<{ requirement_ids: string }>("SELECT GROUP_CONCAT(requirement_id) AS requirement_ids FROM document_edit_unlocks WHERE registration_id = ?", reg.id).catch(() => null),
    reg.project_id ? getReleasedFeedbackReport(chapter.slug, reg.project_id).catch(() => null) : Promise.resolve(null),
  ]);
  const active = reg.status !== "withdrawn" && reg.status !== "rejected";
  const editable = active && chapter.regOpen.student;
  const approvedSras = sras.filter((s) => s.status === "approved");
  const applicableRequirements = requirements.filter((requirement) =>
    documentConditionApplies(requirement.condition_key, project?.methods ?? [])
  );

  return (
    <>
      <DeadlineNotice deadlines={[
        { label: "Statement of Outside Assistance (SOA), documents, and project selection", date: chapter.registrationDeadline ?? EVENT_DEFAULT_ISO.registration, detail: "All required portal items are due; no exceptions." },
        { label: "School payment", date: chapter.paymentDeadline ?? EVENT_DEFAULT_ISO.payment, detail: "Your SRA manages the school payment." },
        { label: "Fair participants announced", date: chapter.finalistSelectionDate ?? EVENT_DEFAULT_ISO.finalistSelection, detail: "Selected students receive final presentation instructions." },
        { label: "Finalist Google Slides", date: chapter.presentationDeadline ?? chapter.eventDate ?? EVENT_DEFAULT_ISO.fair, detail: "Only selected fair participants submit a view-only Google Slides link: docs.google.com/presentation/d/..." },
        { label: "NJSRS fair", date: chapter.eventDate ?? EVENT_DEFAULT_ISO.fair, detail: "Fair day at Millburn High School." },
      ]} />
      <Alert tone={reg.status === "approved" ? "success" : reg.status === "pending" ? "warning" : "error"}>
        {statusText[reg.status]}
      </Alert>
      {reg.fair_selected ? <Alert tone="success">Your project has been selected for the fair. Submit a Google Slides link through Required files below. Set Share → General access to Anyone with the link → Viewer, then test the link in a private window.</Alert> : <Alert tone="info">Final presentation slides are not due at registration. NJSRS will request a Google Slides link only if your project is selected for the fair.</Alert>}

      {feedbackReport && <Card title="Feedback from judging"><p className="mb-4 text-sm font-light">This report was reviewed and released by the NJSRS team. It summarizes the rubric scores and comments submitted by the judging panel.</p><div className="grid gap-4 md:grid-cols-2"><div><h3 className="font-medium text-brand">Strengths</h3><p className="mt-1 whitespace-pre-line text-sm font-light">{feedbackReport.strengths}</p></div><div><h3 className="font-medium text-brand">Improvement suggestions</h3><p className="mt-1 whitespace-pre-line text-sm font-light">{feedbackReport.improvements}</p></div><div><h3 className="font-medium text-brand">Rubric summary</h3><p className="mt-1 whitespace-pre-line text-sm font-light">{feedbackReport.rubric_summary}</p></div>{feedbackReport.judge_comments && <div><h3 className="font-medium text-brand">Judge comments</h3><p className="mt-1 whitespace-pre-line text-sm font-light">{feedbackReport.judge_comments}</p></div>}</div></Card>}

      {active && <StudentCompliancePanel chapter={chapter.slug} requests={signatureRequests} artifacts={signatureArtifacts} mentorInvolved={Boolean(reg.soa_mentor_involved)} soaReviewStatus={reg.soa_review_status} soaReviewNotes={reg.soa_review_notes} soaEditUnlocked={Boolean(reg.soa_edit_unlocked)} soaDeadlinePassed={isDatePastInEastern(chapter.registrationDeadline)} saved={signatureContacts ?? undefined} />}

      {active && <DocumentChecklist chapterSlug={chapter.slug} requirements={applicableRequirements} documents={documents} unlockedRequirementIds={(documentUnlocks?.requirement_ids ?? "").split(",").filter(Boolean)} />}

      {active && <PhotoReleasePanel chapter={chapter.slug} requests={signatureRequests} artifacts={signatureArtifacts} photoOptOut={reg.photo_release_opt_out} />}

      <Card title="Registration">
        <DefinitionList
          items={[
            ["Name", `${user.firstName} ${user.lastName}`],
            ["Email", user.email],
            ["School", school ? `${school.name}${school.town ? ` (${school.town})` : ""}` : null],
            ["Grade", data.grade ? `${data.grade}th` : null],
            ["Shirt size", data.shirtSize],
            ["Project ID", project?.projectCode ?? "Assigned later"],
            ["Entry fee", chapter.studentFee ? `${chapter.studentFee} · Your SRA records the school payment` : "Your SRA records the school payment"],
            [
              "Science Research Advisor",
              (approvedSras.length ? approvedSras : sras).map((s) => (
                <span key={s.registration_id} className="block">
                  {s.first_name} {s.last_name}
                  {s.title ? `, ${s.title}` : ""} ·{" "}
                  <a className="text-brand underline" href={`mailto:${s.email}`}>
                    {s.email}
                  </a>
                </span>
              )),
            ],
          ]}
        />
      </Card>

      {teammates.length > 0 && (
        <Card title="Team partner">
          {teammates.map((t) => (
            <div key={t.user_id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>
                <span className="font-medium">
                  {t.first_name} {t.last_name}
                </span>{" "}
                · {t.email} <StatusBadge status={t.status} />
                {!t.has_password && (
                  <span className="mt-1 block text-xs font-light text-ink-soft">
                    Hasn&apos;t set up their account yet.
                  </span>
                )}
              </span>
              {!t.has_password && (
                <ActionForm action={resendPartnerInviteAction} className="space-y-2">
                  <input type="hidden" name="chapter" value={chapter.slug} />
                  <input type="hidden" name="partnerId" value={t.user_id} />
                  <SubmitButton className={smallButtonClass} pendingText="Sending...">
                    Resend invite
                  </SubmitButton>
                </ActionForm>
              )}
            </div>
          ))}
        </Card>
      )}

      {project && (
        <Card title="Project">
          {editable ? (
            <ActionForm action={updateProjectAction} className="space-y-6">
              <input type="hidden" name="chapter" value={chapter.slug} />
              <ProjectFields defaults={project} categories={categories.map((category) => category.name)} />
              <SubmitButton>Save project</SubmitButton>
              {project.isTeam && (
                <p className="text-xs font-light text-ink-soft">Changes apply to your whole team.</p>
              )}
            </ActionForm>
          ) : (
            <>
              <DefinitionList
                items={[
                  ["Title", project.title],
                  ["Description", <span key="d" className="whitespace-pre-line">{project.description}</span>],
                  ["Domains", project.domains.join("; ")],
                  ["Methodology", project.methods.join("; ")],
                  ["Real-world focus", focusLabel(project)],
                ]}
              />
              {active && (
                <p className="mt-4 text-xs font-light text-ink-soft">
                  Registration is closed, so project details are locked. Contact the NJSRS team for changes.
                </p>
              )}
            </>
          )}
        </Card>
      )}

      {active && (
        <Card title="Withdraw">
          <p className="mb-4 text-sm font-light">
            Can&apos;t attend? Withdrawing lets your advisor and the NJSRS team know. Your partner&apos;s registration is
            not affected.
          </p>
          <ActionForm action={withdrawAction}>
            <input type="hidden" name="chapter" value={chapter.slug} />
            <SubmitButton
              className={dangerButtonClass}
              pendingText="Withdrawing..."
              confirm="Withdraw your registration? You can register again later while registration is open."
            >
              Withdraw registration
            </SubmitButton>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
