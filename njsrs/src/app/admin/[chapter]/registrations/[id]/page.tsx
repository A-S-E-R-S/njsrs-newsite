import Link from "next/link";
import { notFound } from "next/navigation";
import { getRegistrationForAdmin, requireChapterAdmin } from "@/lib/admin";
import { all, parseJSON } from "@/lib/db";
import {
  focusLabel,
  getSchools,
  getSchoolSras,
  getStudentsAtSchool,
  getTeammates,
  toProject,
  type JudgeData,
  type ProjectRow,
  type SraData,
  type StudentData,
} from "@/lib/registrations";
import { ROLE_LABELS, STATUSES } from "@/lib/options";
import {
  changeSchoolAction,
  deleteRegistrationAction,
  markVerifiedAction,
  sendPasswordLinkAction,
  setSchoolPaymentAction,
  setFairSelectionAction,
  setProjectCodeAction,
  setRegistrationStatusAction,
  updateAdminNotesAction,
} from "@/app/actions/admin";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import {
  Card,
  DefinitionList,
  Input,
  Select,
  StatusBadge,
  Textarea,
  dangerButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from "@/components/ui";
import { listSignatureArtifacts, listSignatureRequests } from "@/lib/signatures";
import { formatSignatureTimestamp } from "@/lib/signature-format";
import { listCategories } from "@/lib/categories";
import { assignProjectCategoryAction } from "@/app/actions/categories";

type Props = { params: Promise<{ chapter: string; id: string }> };

const yesNo = (v: boolean | undefined) => (v === undefined ? null : v ? "Yes" : "No");
const pre = (s: string | undefined) => (s ? <span className="whitespace-pre-line">{s}</span> : null);

export default async function RegistrationDetailPage({ params }: Props) {
  const { chapter: slug, id } = await params;
  const { chapter } = await requireChapterAdmin(slug);
  const r = await getRegistrationForAdmin(slug, id);
  if (!r) notFound();

  const otherChapters = await all<{ chapter_slug: string; role: string; status: string }>(
    "SELECT chapter_slug, role, status FROM registrations WHERE user_id = ? AND chapter_slug != ?",
    r.user_id,
    slug
  );
  const schools = r.role === "judge" ? [] : await getSchools(slug);
  const categories = r.role === "student" ? await listCategories(slug) : [];
  const base = { chapter: slug, id: r.id };
  const listHref = `/admin/${slug}/${r.role === "sra" ? "sras" : `${r.role}s`}`;

  let details: React.ReactNode = null;
  if (r.role === "student") {
    const d = parseJSON<StudentData>(r.data, { grade: "", shirtSize: "" });
    const project = r.project_id
      ? toProject({
          id: r.project_id,
          title: r.project_title ?? "",
          description: r.project_description ?? "",
          domains: r.project_domains ?? "[]",
          methods: r.project_methods ?? "[]",
          focus: r.project_focus ?? "",
          focus_other: r.project_focus_other ?? "",
          category_preference: r.project_category_preference ?? "",
          is_team: r.is_team ?? 0,
          project_code: r.project_code,
        } as ProjectRow)
      : null;
    const [teammates, sras, signatureRequests, signatureArtifacts] = await Promise.all([
      r.project_id ? getTeammates(r.project_id, r.user_id) : Promise.resolve([]),
      r.school_id ? getSchoolSras(r.school_id) : Promise.resolve([]),
      listSignatureRequests(r.id).catch(() => []),
      listSignatureArtifacts(r.id).catch(() => []),
    ]);
    details = (
      <>
        <Card title="Student">
          <DefinitionList
            items={[
              ["Grade", d.grade],
              ["Shirt size", d.shirtSize],
              ["School", r.school_name],
              [
                "SRA(s)",
                sras.map((s) => (
                  <span key={s.registration_id} className="block">
                    <Link href={`/admin/${slug}/registrations/${s.registration_id}`} className="text-brand underline">
                      {s.first_name} {s.last_name}
                    </Link>{" "}
                    ({s.email}) <StatusBadge status={s.status} />{r.sra_registration_id === s.registration_id && <span className="ml-2 text-xs font-medium text-brand">Selected SRA</span>}
                  </span>
                )),
              ],
              [
                "Team partner",
                teammates.length
                  ? teammates.map((t) => (
                      <span key={t.registration_id} className="block">
                        <Link href={`/admin/${slug}/registrations/${t.registration_id}`} className="text-brand underline">
                          {t.first_name} {t.last_name}
                        </Link>{" "}
                        ({t.email}) <StatusBadge status={t.status} />
                        {!t.has_password && <span className="text-xs text-amber-700"> · hasn&apos;t set a password</span>}
                      </span>
                    ))
                  : "Individual project",
              ],
              [
                "School payment",
                <ActionForm key="fee" action={setSchoolPaymentAction} className="flex items-center gap-3">
                  <input type="hidden" name="chapter" value={slug} />
                  <input type="hidden" name="schoolId" value={r.school_id ?? ""} />
                  <input type="hidden" name="paid" value={r.school_payment_received ? "0" : "1"} />
                  <span>{r.school_payment_received ? "Received" : "Not received"}</span>
                  <SubmitButton className={smallButtonClass}>{r.school_payment_received ? "Mark unpaid" : "Mark school paid"}</SubmitButton>
                </ActionForm>,
              ],
            ]}
          />
          <ActionForm action={setFairSelectionAction} className="mt-5 flex flex-wrap items-center gap-3">
            <input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={r.id} /><input type="hidden" name="selected" value={r.fair_selected ? "0" : "1"} />
            <SubmitButton className={secondaryButtonClass}>{r.fair_selected ? "Remove fair selection" : "Select for fair"}</SubmitButton>
            <span className="text-sm font-light">{r.fair_selected ? "Final-round Google Slides link requirements are visible." : "Presentation link stays hidden until selected."}</span>
          </ActionForm>
          <div className="mt-6 border-t-2 border-brand-pale pt-5">
            <h3 className="font-medium">Electronic signatures</h3>
            <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <p><strong>Student:</strong> {signatureArtifacts.find((item) => item.purpose === "soa" && item.signer_role === "student")?.signed_at ? `Signed ${formatSignatureTimestamp(signatureArtifacts.find((item) => item.purpose === "soa" && item.signer_role === "student")?.signed_at)}` : "Not signed"}</p>
              {["parent", "teacher", "mentor"].map((role) => {
                const request = signatureRequests.find((item) => item.purpose === "soa" && item.signer_role === role);
                return <p key={role}><strong className="capitalize">{role}:</strong> {role === "mentor" && !r.soa_mentor_involved ? "Covered by SRA" : request?.status === "signed" ? `Signed ${formatSignatureTimestamp(request.signed_at)}` : request ? "Awaiting signature" : "Not requested"}</p>;
              })}
            </div>
            <p className="mt-2 text-xs font-light">Signing timestamps are stored in the audit record. The photo-release waiver is tracked separately when requested.</p>
            <div className="mt-4 grid gap-3 border-t border-brand-pale pt-4 text-sm">
              <p><strong>Student contribution:</strong> {pre(r.soa_student_contribution ?? undefined) ?? "Not submitted"}</p>
              <p><strong>Safety and ethical requirements:</strong> {pre(r.soa_safety_ethics ?? undefined) ?? "Not submitted"}</p>
              {r.soa_mentor_involved ? <p><strong>Mentor contribution:</strong> {pre(r.soa_mentor_contribution ?? undefined) ?? "Not submitted"}</p> : <p><strong>Mentor:</strong> Covered by SRA</p>}
            </div>
          </div>
        </Card>
        {project && (
          <Card title="Project">
            <DefinitionList
              items={[
                ["Title", project.title],
                ["Description", pre(project.description)],
                ["Domains", project.domains.join("; ")],
                ["Methodology", project.methods.join("; ")],
                ["Real-world focus", focusLabel(project)],
              ]}
            />
            <ActionForm action={assignProjectCategoryAction} className="mt-5 flex flex-wrap items-end gap-3">
              <input type="hidden" name="chapter" value={slug} /><input type="hidden" name="projectId" value={r.project_id ?? ""} />
              <label className="text-sm font-medium">Official competition category<Select name="categoryId" required defaultValue={(project.categoryPreference ? categories.find((category) => category.name === project.focus)?.id : null) ?? ""}><option value="">Choose after review</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></label>
              <SubmitButton className={secondaryButtonClass}>Assign category</SubmitButton>
              <p className="basis-full text-xs font-light text-ink-soft">Student preference: {project.categoryPreference || "Not provided"}. This assignment controls judging and room placement.</p>
            </ActionForm>
            <ActionForm action={setProjectCodeAction} className="mt-5 flex flex-wrap items-end gap-3">
              <input type="hidden" name="chapter" value={slug} />
              <input type="hidden" name="id" value={r.id} />
              <label className="text-sm font-medium">
                Project ID
                <Input name="code" defaultValue={project.projectCode ?? ""} maxLength={30} className="mt-1 w-40 font-mono" />
              </label>
              <SubmitButton className={smallButtonClass}>Save ID</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </>
    );
  } else if (r.role === "sra") {
    const d = parseJSON<SraData>(r.data, { title: "" });
    const students = r.school_id ? await getStudentsAtSchool(r.school_id) : [];
    details = (
      <Card title="Advisor">
        <DefinitionList
          items={[
            ["Title", d.title],
            ["School", r.school_name ? `${r.school_name}${r.school_town ? ` (${r.school_town})` : ""}` : null],
            [
              "Chaperone",
              d.chaperone
                ? `${d.chaperone.name}${d.chaperone.self ? " (the SRA)" : ""} · ${d.chaperone.email} · ${d.chaperone.phone}`
                : "Not set yet",
            ],
            [
              `Students at school (${students.length})`,
              students.length
                ? students.map((s) => (
                    <span key={s.registration_id} className="block">
                      <Link href={`/admin/${slug}/registrations/${s.registration_id}`} className="text-brand underline">
                        {s.first_name} {s.last_name}
                      </Link>{" "}
                      · {s.project_title} <StatusBadge status={s.status} />
                    </span>
                  ))
                : "None yet",
            ],
          ]}
        />
      </Card>
    );
  } else {
    const d = parseJSON<Partial<JudgeData>>(r.data, {});
    details = (
      <Card title="Judge application">
        <DefinitionList
          items={[
            ["Address", d.address],
            ["Institution", d.institution],
            ["Department", d.department],
            ["Position", d.position],
            ["Employment", d.employmentStatus],
            ["Highest degree", [d.degree, d.degreeDate].filter(Boolean).join(", ")],
            ["Discipline", d.discipline],
            ["Expertise", pre(d.expertise)],
            ["Judged before", yesNo(d.hasJudged)],
            ["Judging experience", pre(d.judgingExperience)],
            ["Commits to all projects", yesNo(d.commitAll)],
            ["Knows students", yesNo(d.knowsStudents)],
            ["Known students", pre(d.knownStudents)],
            ["Mentoring", yesNo(d.mentoring)],
            ["Mentoring details", pre(d.mentoringDetails)],
            ["Availability", d.availability],
          ]}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Link href={listHref} className="text-sm text-brand underline">
        ← Back to {r.role === "sra" ? "SRAs" : `${r.role}s`}
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-bold">
          {r.first_name} {r.last_name}
        </h2>
        <span className="text-sm font-light">{ROLE_LABELS[r.role]}</span>
        <StatusBadge status={r.status} />
      </div>

      <Card title="Contact">
        <DefinitionList
          items={[
            ["Email", <a key="e" href={`mailto:${r.email}`} className="text-brand underline">{r.email}</a>],
            ["Email verified", r.email_verified_at ? r.email_verified_at.slice(0, 10) : "Not yet"],
            ["Account", r.has_password ? "Password set" : "Invited; hasn't set a password yet"],
            ["Phone", r.phone],
            ["Registered", r.created_at.slice(0, 16).replace("T", " ") + " UTC"],
            [
              "Other chapters",
              otherChapters.length ? otherChapters.map((o) => `${o.chapter_slug} (${o.role}, ${o.status})`).join("; ") : null,
            ],
          ]}
        />
        <div className="mt-5 flex flex-wrap gap-3">
          <ActionForm action={sendPasswordLinkAction} className="space-y-2">
            <input type="hidden" name="chapter" value={slug} />
            <input type="hidden" name="userId" value={r.user_id} />
            <SubmitButton className={smallButtonClass} pendingText="Sending...">
              {r.has_password ? "Email password reset link" : "Resend set-password invite"}
            </SubmitButton>
          </ActionForm>
          {!r.email_verified_at && (
            <ActionForm action={markVerifiedAction} className="space-y-2">
              <input type="hidden" name="chapter" value={slug} />
              <input type="hidden" name="userId" value={r.user_id} />
              <SubmitButton className={smallButtonClass}>Mark email verified</SubmitButton>
            </ActionForm>
          )}
        </div>
      </Card>

      <Card title="Status">
        <ActionForm action={setRegistrationStatusAction} className="space-y-4">
          <input type="hidden" name="chapter" value={slug} />
          <input type="hidden" name="id" value={r.id} />
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">
              Status
              <Select name="status" defaultValue={r.status} className="mt-1 w-48">
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s[0].toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex items-center gap-2 pb-3 text-sm">
              <input type="hidden" name="notifyField" value="1" />
              <input type="checkbox" name="notify" value="true" defaultChecked className="h-4 w-4 accent-brand" />
              Email them about approval / rejection
            </label>
            <SubmitButton className={secondaryButtonClass}>Update status</SubmitButton>
          </div>
        </ActionForm>
      </Card>

      {details}

      {r.role !== "judge" && (
        <Card title="School">
          <ActionForm action={changeSchoolAction} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="chapter" value={slug} />
            <input type="hidden" name="id" value={r.id} />
            <label className="text-sm font-medium">
              Move to school
              <Select name="schoolId" defaultValue={r.school_id ?? ""} className="mt-1 max-w-sm">
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </label>
            <SubmitButton className={smallButtonClass}>Move</SubmitButton>
          </ActionForm>
          {r.role === "student" && r.is_team ? (
            <p className="mt-2 text-xs font-light text-ink-soft">Moving a team student moves their partner too.</p>
          ) : null}
        </Card>
      )}

      <Card title="Admin notes">
        <ActionForm action={updateAdminNotesAction} className="space-y-3">
          <input type="hidden" name="chapter" value={slug} />
          <input type="hidden" name="id" value={r.id} />
          <label className="block text-sm font-medium">Private admin notes<span className="mt-1 block text-xs font-light text-ink-soft">Only {chapter.shortName} administrators can see these notes.</span><Textarea name="notes" rows={4} defaultValue={r.admin_notes} maxLength={5000} /></label>
          <SubmitButton className={smallButtonClass}>Save notes</SubmitButton>
        </ActionForm>
      </Card>

      <Card title="Delete">
        <p className="mb-3 text-sm font-light">
          Permanently removes this registration{r.role === "student" ? " (and the project, if no partner remains on it)" : ""}.
          The person&apos;s account stays so they can register again. Prefer setting the status to withdrawn or rejected
          to keep a record.
        </p>
        <ActionForm action={deleteRegistrationAction}>
          <input type="hidden" name="chapter" value={slug} />
          <input type="hidden" name="id" value={r.id} />
          <SubmitButton
            className={dangerButtonClass}
            pendingText="Deleting..."
            confirm={`Permanently delete ${r.first_name} ${r.last_name}'s registration?`}
          >
            Delete registration
          </SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
