import type { Chapter } from "@/lib/chapters";
import { formatDate } from "@/lib/chapters";
import { parseJSON } from "@/lib/db";
import { listCategories } from "@/lib/categories";
import { getJudgeSoaSummary, JUDGING_CRITERIA, listJudgeAssignments, listJudgeProjectDocuments, listJudgeTieBreaks, scoreMap } from "@/lib/judging";
import { listSpecialAwardsForJudge } from "@/lib/awards";
import type { JudgeData, RegistrationRow } from "@/lib/registrations";
import { submitJudgeScoreAction, submitTieBreakVoteAction } from "@/app/actions/judging";
import { requestCategorySwitchAction } from "@/app/actions/categories";
import { updateJudgeDetailsAction, withdrawAction } from "@/app/actions/dashboard";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Alert, Card, DefinitionList, Field, Select, Textarea, dangerButtonClass } from "@/components/ui";
import DeadlineNotice from "@/components/dashboard/DeadlineNotice";
import { EVENT_DEFAULT_ISO } from "@/lib/event";
import DocumentPreview from "@/components/documents/DocumentPreview";

export default async function JudgeDashboard({ reg, chapter }: { reg: RegistrationRow; chapter: Chapter }) {
  const d = parseJSON<Partial<JudgeData>>(reg.data, {});
  const categories = await listCategories(chapter.slug);
  const assignments = reg.status === "approved" ? await listJudgeAssignments(reg.user_id, chapter.slug) : [];
  const preliminary = await Promise.all(assignments.filter((a) => a.format === "preliminary").map(async (a) => [a.id, await listJudgeProjectDocuments(reg.user_id, a.project_id)] as const));
  const preliminaryDocs = new Map(preliminary);
  const soaSummaries = new Map(await Promise.all(assignments.map(async (assignment) => [assignment.id, await getJudgeSoaSummary(reg.user_id, chapter.slug, assignment.project_id)] as const)));
  const tieBreaks = reg.status === "approved" ? await listJudgeTieBreaks(reg.user_id, chapter.slug) : [];
  const specialAwards = reg.status === "approved" ? await listSpecialAwardsForJudge(reg.user_id, chapter.slug) : [];
  const active = reg.status !== "withdrawn" && reg.status !== "rejected";
  const options = chapter.judgeAvailability.includes(d.availability ?? "")
    ? chapter.judgeAvailability
    : [...chapter.judgeAvailability, ...(d.availability ? [d.availability] : [])];

  return (
    <>
      <DeadlineNotice deadlines={[
        { label: "Judge registration closes", date: chapter.registrationDeadline ?? EVENT_DEFAULT_ISO.registration, detail: "Complete your application and availability before the configured deadline." },
        { label: "NJSRS fair", date: chapter.eventDate ?? EVENT_DEFAULT_ISO.fair, detail: "Review your assignments and availability before the event." },
      ]} />
      {reg.status === "pending" && (
        <Alert tone="warning">
          <strong className="font-medium">Thanks for volunteering!</strong> An NJSRS administrator will review your
          registration and email you once you&apos;re approved.
        </Alert>
      )}
      {reg.status === "approved" && (
        <Alert tone="success">
          You&apos;re approved to judge at {chapter.shortName}
          {chapter.eventDate ? ` on ${formatDate(chapter.eventDate)}` : ""}. We&apos;ll email project assignments and
          logistics before the event.
        </Alert>
      )}
      {reg.status === "rejected" && <Alert tone="error">Your judge registration was not approved this year.</Alert>}
      {reg.status === "withdrawn" && <Alert tone="info">You withdrew this registration.</Alert>}

      {reg.status === "approved" && (
        <Card title="Tie-break decisions">
          {tieBreaks.length === 0 ? <p className="text-sm font-light">No tie-break vote is waiting for you.</p> : <div className="space-y-4"><p className="text-sm font-light">The system detected a close tie involving projects you judged. Vote for the strongest project below; the result is decided by the judging panel, not by an administrator.</p>{tieBreaks.map((tie) => <ActionForm key={`${tie.roundId}-${tie.tieGroup}`} action={submitTieBreakVoteAction} className="border-2 border-brand-pale p-4"><input type="hidden" name="chapter" value={chapter.slug} /><input type="hidden" name="roundId" value={tie.roundId} /><input type="hidden" name="tieGroup" value={tie.tieGroup} /><Field label={`${tie.roundName}: choose one project`}><Select name="winnerProjectId" defaultValue={tie.vote ?? ""} required><option value="">Select project</option>{tie.projects.map((project) => <option key={project.id} value={project.id}>{project.code ?? "Project"} · {project.title}</option>)}</Select></Field><SubmitButton className="mt-3">Submit tie-break vote</SubmitButton></ActionForm>)}</div>}
        </Card>
      )}

      {reg.status === "approved" && (
        <Card title="Special awards assigned to you">
          {specialAwards.length === 0 ? <p className="text-sm font-light">No special awards have been assigned yet.</p> : <ul className="space-y-3">{specialAwards.map((award) => <li key={award.id} className="border-l-4 border-brand-pale pl-4"><p className="font-medium">{award.name}</p>{award.donor && <p className="text-sm text-brand">Presented by {award.donor}</p>}{award.description && <p className="mt-1 text-sm font-light">{award.description}</p>}</li>)}</ul>}
        </Card>
      )}

      {reg.status === "approved" && (
        <Card title="Judging assignments">
          <Alert tone="warning"><strong className="font-medium">Event-day scoring:</strong> wait for your room proctor to open scoring before entering scores. Submit every score before the proctor ends the period; after it ends, submissions are locked. <a href="/judgingrubric.pdf" target="_blank" rel="noreferrer" className="font-medium underline">View the judging rubric</a>.</Alert>
          {assignments.length === 0 ? (
            <p className="text-sm font-light">No projects have been assigned yet. The NJSRS team will add them when the event schedule is ready.</p>
          ) : (
            <div className="space-y-6">
              {assignments.map((assignment) => {
                const scores = scoreMap(assignment.score_json);
                const isPreliminary = assignment.format === "preliminary";
                const soaSummary = soaSummaries.get(assignment.id);
                const canScore = Boolean(soaSummary?.completed_at) && (isPreliminary || (assignment.scoring_status === "open" && assignment.judge_attendance_status !== "absent" && assignment.student_attendance_status !== "absent"));
                return (
                  <div key={assignment.id} className="border-2 border-brand-pale p-5">
                    <div className="flex flex-wrap justify-between gap-3">
                      <div>
                        <p className="font-condensed text-lg uppercase text-brand">{assignment.round_name} · {assignment.format}</p>
                        <h3 className="mt-1 text-xl font-bold">{assignment.project_code ?? "Project"}: {assignment.project_title}</h3>
                        <p className="mt-1 text-sm font-light">{assignment.project_category}{assignment.room ? ` · ${assignment.room}` : ""}{assignment.session_label ? ` · ${assignment.session_label}` : ""}</p>
                        {soaSummaries.get(assignment.id) && <details className="mt-3 border-2 border-brand-pale bg-strip p-3 text-sm"><summary className="cursor-pointer font-medium text-brand">Review non-identifying SOA summary</summary><div className="mt-3 space-y-3"><p className="text-xs font-light text-ink-soft">This summary contains no names, emails, signatures, or other identifying information. Use it to understand independence, assistance, and safety oversight.</p><div><p className="font-medium">Student contribution</p><p className="mt-1 whitespace-pre-line font-light">{soaSummaries.get(assignment.id)?.student_contribution || "Not provided"}</p></div><div><p className="font-medium">Outside assistance</p><p className="mt-1 whitespace-pre-line font-light">{soaSummaries.get(assignment.id)?.outside_assistance || "Not provided"}</p></div>{soaSummaries.get(assignment.id)?.mentor_involved ? <div><p className="font-medium">Mentor contribution</p><p className="mt-1 whitespace-pre-line font-light">{soaSummaries.get(assignment.id)?.mentor_contribution || "Not provided"}</p></div> : <p className="font-light">No separate mentor reported; the SRA covers that assurance role.</p>}<div><p className="font-medium">AI or generative-tool use</p><p className="mt-1 whitespace-pre-line font-light">{soaSummaries.get(assignment.id)?.ai_disclosure || "Not provided"}</p></div><div><p className="font-medium">Safety and ethical requirements</p><p className="mt-1 whitespace-pre-line font-light">{soaSummaries.get(assignment.id)?.safety_ethics || "Not provided"}</p></div><p className="border-t border-brand-pale pt-2 text-xs font-medium text-ink-soft">SOA status: {soaSummaries.get(assignment.id)?.completed_at ? "Completed" : "In progress"}</p></div></details>}
                        {isPreliminary ? <div className="mt-3 space-y-3"><div><p className="text-sm font-medium">Review documents</p>{(preliminaryDocs.get(assignment.id) ?? []).map((doc) => <div key={doc.id} className="text-sm"><span>{doc.name} · {doc.status}</span><DocumentPreview id={doc.id} name={doc.original_name} contentType={doc.content_type} /></div>)}</div><ActionForm action={requestCategorySwitchAction} className="border-t border-brand-pale pt-3"><input type="hidden" name="chapter" value={chapter.slug} /><input type="hidden" name="projectId" value={assignment.project_id} /><input type="hidden" name="roundId" value={assignment.round_id} /><Field label="Request a category review" hint="The administrator must approve any category change."><Select name="categoryId" required defaultValue=""><option value="">Choose a better-fitting category...</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></Field><Field label="Why might this project fit better there?" required><Textarea name="reason" rows={2} maxLength={2000} required /></Field><SubmitButton className="mt-2">Request category switch</SubmitButton></ActionForm></div> : <a href={`/api/documents/project/${assignment.project_id}`} className="mt-2 inline-block text-sm font-medium text-brand underline">Download presentation file</a>}
                      </div>
                      {assignment.submitted_at && <span className="text-sm font-medium text-green-700">Submitted</span>}
                    </div>
                    <p className="mt-4 whitespace-pre-line text-sm font-light leading-relaxed">{assignment.project_description}</p>
                    {(!soaSummary || !soaSummary.completed_at) && <Alert tone="error">The non-identifying SOA summary is required before scoring. The event team must resolve a missing or incomplete SOA.</Alert>}
                    {!isPreliminary && soaSummary && !canScore && <Alert tone={assignment.judge_attendance_status === "absent" ? "error" : assignment.student_attendance_status === "absent" ? "warning" : assignment.scoring_status === "closed" ? "error" : "info"}>{assignment.judge_attendance_status === "absent" ? "You are marked absent for this round and cannot score." : assignment.student_attendance_status === "absent" ? "This student is marked absent and cannot be scored." : assignment.scoring_status === "closed" ? "The proctor ended scoring for this room. No further scores can be submitted." : "Scoring is not open yet. Wait for the proctor to complete attendance and open the scoring period."}</Alert>}
                    <ActionForm action={submitJudgeScoreAction} className="mt-5 space-y-4">
                      <input type="hidden" name="assignmentId" value={assignment.id} />
                      <label className="flex items-start gap-3 border-2 border-brand-pale bg-strip px-3 py-3 text-sm"><input type="checkbox" name="soaReviewed" required disabled={!canScore} className="mt-0.5 h-4 w-4 accent-brand" />I reviewed the non-identifying SOA summary and considered the student&apos;s independence when applying the judging rubric.</label>
                      <div className="grid gap-4 sm:grid-cols-2">
                        {JUDGING_CRITERIA.map(([key, label, points]) => (
                          <Field key={key} label={`${label} (1–5 rating; ${points} weighted points)`} required>
                            <Select name={`score_${key}`} defaultValue={scores[key]?.toString() ?? ""} required disabled={!canScore}>
                              <option value="">Select score</option>
                              {[1, 2, 3, 4, 5].map((score) => <option key={score} value={score}>{score}</option>)}
                            </Select>
                          </Field>
                        ))}
                      </div>
                      <Field label="Feedback for the student" hint="Note strengths, limitations, and one useful next question.">
                        <Textarea name="comments" rows={4} defaultValue={assignment.comments ?? ""} maxLength={5000} disabled={!canScore} />
                      </Field>
                      <Field label="Your rank recommendation" hint="Admins use this as a secondary tie-break signal.">
                        <Select name="rankChoice" defaultValue={assignment.rank_choice?.toString() ?? ""} disabled={!canScore}>
                          <option value="">No rank recommendation</option>
                          {Array.from({ length: 20 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
                        </Select>
                      </Field>
                      <SubmitButton disabled={!canScore}>Save evaluation</SubmitButton>
                    </ActionForm>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      <Card title="Your application">
        <DefinitionList
          items={[
            ["Institution", [d.institution, d.department].filter(Boolean).join(", ")],
            ["Position", d.position],
            ["Highest degree", [d.degree, d.discipline, d.degreeDate].filter(Boolean).join(", ")],
            ["Expertise", <span key="e" className="whitespace-pre-line">{d.expertise}</span>],
            ["Judged before", d.hasJudged ? "Yes" : "No"],
          ]}
        />
        <p className="mt-4 text-xs font-light text-ink-soft">
          Need to change something else? Email {chapter.email ?? "the NJSRS team"}.
        </p>
      </Card>

      {active && (
        <Card title="Availability & conflicts">
          <ActionForm action={updateJudgeDetailsAction} className="space-y-5">
            <input type="hidden" name="chapter" value={chapter.slug} />
            {options.length > 0 && (
              <Field label={`Availability${chapter.eventDate ? ` on ${formatDate(chapter.eventDate)}` : ""}`}>
                <Select name="availability" defaultValue={d.availability}>
                  {options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Do you know any students who may compete?">
              <Select name="knowsStudents" defaultValue={d.knowsStudents ? "yes" : "no"}>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </Select>
            </Field>
            <Field label="If yes, who?">
              <Textarea name="knownStudents" rows={2} defaultValue={d.knownStudents} maxLength={2000} />
            </Field>
            <Field label="Are you mentoring any students this year?">
              <Select name="mentoring" defaultValue={d.mentoring ? "yes" : "no"}>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </Select>
            </Field>
            <Field label="Mentoring details">
              <Textarea name="mentoringDetails" rows={2} defaultValue={d.mentoringDetails} maxLength={2000} />
            </Field>
            <SubmitButton>Save changes</SubmitButton>
          </ActionForm>
        </Card>
      )}

      {active && (
        <Card title="Withdraw">
          <ActionForm action={withdrawAction}>
            <input type="hidden" name="chapter" value={chapter.slug} />
            <SubmitButton
              className={dangerButtonClass}
              pendingText="Withdrawing..."
              confirm="Withdraw as a judge? You can register again later while registration is open."
            >
              Withdraw as judge
            </SubmitButton>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
