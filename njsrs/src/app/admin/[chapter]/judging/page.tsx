import { requireChapterAdmin } from "@/lib/admin";
import { JUDGING_CRITERIA, listApprovedJudges, listApprovedProjects, listJudgingRounds, listRoundAssignments, listRoundResults, scoreMap } from "@/lib/judging";
import { adminManualScoreAction, autoAssignMainRoundAction, buildPreliminaryAssignmentsAction, createJudgeAssignmentAction, createJudgingRoundAction, removeJudgeAssignmentAction } from "@/app/actions/judging";
import { revealFinalistsAction } from "@/app/actions/admin";
import { getChapter } from "@/lib/chapters";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, Select } from "@/components/ui";

type Props = { params: Promise<{ chapter: string }> };

export default async function JudgingAdminPage({ params }: Props) {
  const { chapter: slug } = await params;
  await requireChapterAdmin(slug);
  const chapter = await getChapter(slug);
  const [rounds, judges, projects] = await Promise.all([
    listJudgingRounds(slug),
    listApprovedJudges(slug),
    listApprovedProjects(slug),
  ]);
  const assignmentsByRound = await Promise.all(rounds.map(async (round) => [round.id, await listRoundAssignments(slug, round.id)] as const));
  const resultsByRound = await Promise.all(rounds.map(async (round) => [round.id, await listRoundResults(slug, round.id)] as const));

  return (
    <div className="space-y-6">
      <Card title="Final-round finalists">
        <p className="text-sm font-light">The system automatically advances each oral category&apos;s 1st-place project after all oral judging rooms finish. Results stay private during judging and lunch until you reveal them publicly.</p>
        <ActionForm action={revealFinalistsAction} className="mt-4 flex flex-wrap items-center gap-3">
          <input type="hidden" name="chapter" value={slug} />
          <SubmitButton disabled={!!chapter?.finalistsRevealed} confirm="Reveal the final-round finalists publicly and send selection emails now?">{chapter?.finalistsRevealed ? "Finalists already revealed" : "Reveal Final Round Finalists"}</SubmitButton>
        </ActionForm>
      </Card>
      <Card title="Create a judging round">
        <p className="text-sm font-light">Create a live oral, poster, or final round before assigning judges to projects.</p>
        <ActionForm action={createJudgingRoundAction} className="mt-5 grid gap-4 sm:grid-cols-[2fr_1fr_auto]" resetOnSuccess>
          <input type="hidden" name="chapter" value={slug} />
          <Field label="Round name" required>
            <Input name="name" required placeholder="Oral judging — morning session" />
          </Field>
          <Field label="Format" required>
            <Select name="format" defaultValue="oral" required>
              <option value="oral">Oral</option>
              <option value="poster">Poster</option>
              <option value="final">Final round</option>
              <option value="preliminary">Preliminary review</option>
            </Select>
          </Field>
          <div className="self-end"><SubmitButton>Create round</SubmitButton></div>
        </ActionForm>
      </Card>

      <Card title="Preliminary review setup">
        <p className="text-sm font-light">Preliminary review is asynchronous: judges review the paper, abstract, and required forms before fair selection. It does not use rooms, proctors, event attendance, or timers.</p>
        <ActionForm action={buildPreliminaryAssignmentsAction} className="mt-4 grid gap-4 sm:grid-cols-[2fr_1fr_auto]">
          <input type="hidden" name="chapter" value={slug} />
          <Field label="Preliminary round" required><Select name="roundId" required><option value="">Choose a preliminary round</option>{rounds.filter((r) => r.format === "preliminary").map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
          <Field label="Judges per project" hint="Two is recommended."><Input name="judgesPerProject" type="number" min="1" max="5" defaultValue="2" /></Field>
          <div className="self-end"><SubmitButton confirm="Build preliminary assignments? Existing assignments and scores will be preserved.">Build assignments</SubmitButton></div>
        </ActionForm>
        {rounds.filter((r) => r.format === "preliminary").map((r) => { const items = assignmentsByRound.find(([id]) => id === r.id)?.[1] ?? []; const submitted = items.filter((a) => a.submitted_at).length; const projectsScored = new Set(items.filter((a) => a.submitted_at).map((a) => a.project_id)).size; return <div key={r.id} className="mt-4 rounded border border-brand-pale p-4 text-sm"><p className="font-medium">{r.name}</p><p className="mt-1 font-light">{projectsScored} projects have at least one completed review · {submitted}/{items.length} judge evaluations submitted.</p></div>; })}
      </Card>

      <Card title="Automatic main-round assignments">
        <p className="text-sm font-light">Choose a main round and the number of judges per project. The system balances workloads, uses the configured room, and preserves every assignment already made. You can review and adjust the result below.</p>
        <ActionForm action={autoAssignMainRoundAction} className="mt-4 grid gap-4 sm:grid-cols-[2fr_1fr_auto]">
          <input type="hidden" name="chapter" value={slug} />
          <Field label="Main round" required><Select name="roundId" required defaultValue=""><option value="">Choose an oral, poster, or final round</option>{rounds.filter((round) => ["oral", "poster", "final"].includes(round.format)).map((round) => <option key={round.id} value={round.id}>{round.name} · {round.format}</option>)}</Select></Field>
          <Field label="Judges per project" hint="Three is a good default."><Input name="judgesPerProject" type="number" min="1" max="5" defaultValue="3" /></Field>
          <div className="self-end"><SubmitButton confirm="Create balanced assignments for every fair-selected project? Existing assignments will be preserved.">Build assignments</SubmitButton></div>
        </ActionForm>
      </Card>

      <Card title="Manual assignment adjustments">
        <p className="mb-4 text-sm font-light">Use this only for exceptions. Remove an assignment from the table below or add one project at a time.</p>
        {rounds.length === 0 ? (
          <p className="text-sm font-light">Create a round first.</p>
        ) : judges.length === 0 || projects.length === 0 ? (
          <p className="text-sm font-light">You need at least one approved judge and one approved student project.</p>
        ) : (
          <ActionForm action={createJudgeAssignmentAction} className="grid gap-4 sm:grid-cols-2" resetOnSuccess>
            <input type="hidden" name="chapter" value={slug} />
            <Field label="Round" required>
              <Select name="roundId" required>
                {rounds.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.format}</option>)}
              </Select>
            </Field>
            <Field label="Judge" required>
              <Select name="judgeId" required>
                {judges.map((j) => <option key={j.id} value={j.id}>{j.name} · {j.institution}</option>)}
              </Select>
            </Field>
            <Field label="Project" required>
              <Select name="projectId" required>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code ?? "Unassigned"} · {p.title} {p.category ? `· ${p.category}` : ""}</option>)}
              </Select>
            </Field>
            <Field label="Room">
              <Input name="room" placeholder="Room 201" maxLength={100} />
            </Field>
            <Field label="Session">
              <Input name="session" placeholder="10:00 AM" maxLength={100} />
            </Field>
            <Field label="Order">
              <Input name="order" type="number" min="0" defaultValue="0" />
            </Field>
            <div className="sm:col-span-2"><SubmitButton>Assign project</SubmitButton></div>
          </ActionForm>
        )}
      </Card>

      <Card title="Rounds">
        {rounds.length === 0 ? <p className="text-sm font-light">No rounds yet.</p> : (
          <ul className="divide-y-2 divide-brand-pale">
            {rounds.map((r) => {
              const assignments = assignmentsByRound.find(([id]) => id === r.id)?.[1] ?? [];
              const results = resultsByRound.find(([id]) => id === r.id)?.[1] ?? [];
              return (
                <li key={r.id} className="py-3">
                  <div className="flex flex-wrap justify-between gap-3"><span className="font-medium">{r.name}</span><span className="text-sm font-light uppercase">{r.format} · {assignments.length} assignments</span></div>
                  {assignments.length > 0 && (
                    <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-brand-pale text-xs uppercase text-ink-soft"><tr><th className="px-2 py-2">Project</th><th className="px-2 py-2">Judge</th><th className="px-2 py-2">Schedule</th><th className="px-2 py-2">Evaluation</th><th className="px-2 py-2">Change</th></tr></thead><tbody>{assignments.map((a) => { const scores = scoreMap(a.score_json); return <tr key={a.id} className="border-b border-brand-pale align-top"><td className="px-2 py-2">{a.project_code ?? "Project"} · {a.project_title}</td><td className="px-2 py-2">{a.judge_name}</td><td className="px-2 py-2">{[a.room, a.session_label].filter(Boolean).join(" · ") || "Not scheduled"}</td><td className="px-2 py-2"><span className={a.submitted_at ? "text-green-700" : "text-amber-700"}>{a.submitted_at ? "Submitted" : "Pending"}</span><details className="mt-2"><summary className="cursor-pointer text-xs font-medium text-brand">Enter paper score</summary><ActionForm action={adminManualScoreAction} className="mt-2 min-w-[420px] space-y-2"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="assignmentId" value={a.id} /><div className="grid grid-cols-2 gap-2">{JUDGING_CRITERIA.map(([key, label, points]) => <Field key={key} label={`${label} (${points} weighted points)`}><Select name={`score_${key}`} defaultValue={scores[key]?.toString() ?? ""} required><option value="">Score 1–5</option>{[1,2,3,4,5].map((score) => <option key={score} value={score}>{score}</option>)}</Select></Field>)}</div><Field label="Comments"><Input name="comments" defaultValue={a.comments ?? ""} maxLength={5000} /></Field><Field label="Rank recommendation"><Input name="rankChoice" type="number" min="1" defaultValue={a.rank_choice ?? ""} /></Field><SubmitButton className="px-3 py-2">Save manual score</SubmitButton></ActionForm></details></td><td className="px-2 py-2"><ActionForm action={removeJudgeAssignmentAction}><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="assignmentId" value={a.id} /><SubmitButton className="px-2 py-1 text-xs" confirm="Remove this judge assignment?">Remove</SubmitButton></ActionForm></td></tr>; })}</tbody></table></div>
                  )}
                  {results.length > 0 && <div className="mt-4 border-t border-brand-pale pt-3"><p className="text-sm font-medium">Equity-aware results</p><p className="mt-1 text-xs font-light">Scores use a trimmed mean when four or more judges score a project. Close ties are sent to the assigned judges for a structured tie-break vote; admins monitor the result but do not choose the winner.</p><div className="mt-2 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-brand-pale text-xs uppercase text-ink-soft"><tr><th className="px-2 py-2">Rank</th><th className="px-2 py-2">Project</th><th className="px-2 py-2">Robust mean</th><th className="px-2 py-2">Median</th><th className="px-2 py-2">Judges</th></tr></thead><tbody>{results.map((result, index) => <tr key={result.projectId} className="border-b border-brand-pale"><td className="px-2 py-2">{index + 1}</td><td className="px-2 py-2">{result.projectCode ?? "Project"} · {result.projectTitle}</td><td className="px-2 py-2">{result.robustMean?.toFixed(2) ?? "Pending"}</td><td className="px-2 py-2">{result.median?.toFixed(2) ?? "—"}</td><td className="px-2 py-2">{result.submittedCount}/{result.judgeCount}{result.tied && <span className="ml-2 text-amber-700">Awaiting judge vote</span>}</td></tr>)}</tbody></table></div></div>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
