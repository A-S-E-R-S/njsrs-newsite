import { requireChapterAdmin } from "@/lib/admin";
import { all, first } from "@/lib/db";
import { getSponsors, sponsorTierNames } from "@/lib/sponsors";
import { listAwardWinners, listSpecialAwardJudges, listSpecialAwards } from "@/lib/awards";
import { listApprovedJudges, listApprovedProjects, listJudgingRounds } from "@/lib/judging";
import { listFeedbackReports } from "@/lib/feedback";
import { canvaConnection } from "@/lib/canva";
import { disconnectCanvaAction, inspectCanvaTemplateAction, createCanvaCertificateBatchAction, syncCanvaCertificateBatchAction } from "@/app/actions/canva";
import { generateAllFeedbackReportsAction, generateFeedbackReportAction, releaseFeedbackReportAction, saveFeedbackReportAction } from "@/app/actions/feedback";
import {
  assignSpecialAwardJudgeAction,
  deleteAwardWinnerAction,
  deleteSpecialAwardAction,
  deleteSponsorAction,
  removeSpecialAwardJudgeAction,
  saveSpecialAwardAction,
  saveSponsorAction,
  toggleSponsorVisibilityAction,
  saveAwardWinnerAction,
  removeCanvaTemplateAction,
  saveCanvaTemplateAction,
} from "@/app/actions/awards";
import ActionForm from "@/components/ActionForm";
import InlineAction from "@/components/InlineAction";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, Select, Textarea, dangerButtonClass, secondaryButtonClass, smallButtonClass } from "@/components/ui";

type Props = { params: Promise<{ chapter: string }> };

export default async function AwardsAdminPage({ params }: Props) {
  const { chapter: slug } = await params;
  await requireChapterAdmin(slug);
  const [sponsors, awards, judges, awardJudges, winners, projects, rounds, feedbackReports, canvaTemplate, canvaConnectionRow, canvaBatches] = await Promise.all([
    getSponsors(slug, true), listSpecialAwards(slug), listApprovedJudges(slug), listSpecialAwardJudges(slug), listAwardWinners(slug), listApprovedProjects(slug), listJudgingRounds(slug), listFeedbackReports(slug), first<{ template_url: string; template_id: string; template_kind: string; notes: string; dataset_json: string; dataset_checked_at: string | null; dataset_error: string }>("SELECT template_url, template_id, template_kind, notes, dataset_json, dataset_checked_at, dataset_error FROM canva_template_settings WHERE chapter_slug = ? AND active = 1", slug).catch(() => null), canvaConnection(slug), all<{ id: string; status: string; total: number; completed: number; error_message: string; created_at: string }>("SELECT id, status, total, completed, error_message, created_at FROM canva_certificate_batches WHERE chapter_slug = ? ORDER BY created_at DESC LIMIT 10", slug).catch(() => []),
  ]);
  const assigned = (awardId: string) => awardJudges.filter((judge) => judge.award_id === awardId);

  return (
    <div className="space-y-6">
      <Card title="Sponsors">
        <p className="mb-5 text-sm font-light">Add, edit, reorder, or remove sponsors shown on the homepage and Donate page. Logo paths can use a file in <code>/public</code>.</p>
        <div className="space-y-5">
          {sponsors.map((sponsor) => (
            <div key={sponsor.id} className="border-2 border-brand-pale p-4">
              <>
              <ActionForm action={saveSponsorAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={sponsor.id} />
                <Field label="Sponsor name" required><Input name="name" defaultValue={sponsor.name} required maxLength={200} /></Field>
                <Field label="Tier"><Select name="tier" defaultValue={sponsor.tier}>{sponsorTierNames().map((tier) => <option key={tier}>{tier}</option>)}</Select></Field>
                <Field label="Amount / level"><Input name="amount" defaultValue={sponsor.amount} maxLength={100} /></Field>
                <Field label="Display order"><Input name="sortOrder" type="number" defaultValue={sponsor.sort_order} min="0" /></Field>
                <Field label="Logo path or URL"><Input name="logo" defaultValue={sponsor.logo} maxLength={300} placeholder="/images/sponsors/logo.png" /></Field>
                <Field label="Website"><Input name="url" type="url" defaultValue={sponsor.url} maxLength={300} placeholder="https://" /></Field>
                <Field label="Notes" className="sm:col-span-2"><Input name="notes" defaultValue={sponsor.notes} maxLength={1000} /></Field>
                <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4"><SubmitButton className={secondaryButtonClass}>Save sponsor</SubmitButton></div>
              </ActionForm>
                <div className="flex flex-wrap items-center gap-2"><span className={`text-xs font-medium uppercase ${sponsor.active ? "text-green-700" : "text-ink-soft"}`}>{sponsor.active ? "Publicly visible" : "Hidden publicly"}</span><InlineAction action={toggleSponsorVisibilityAction} fields={{ chapter: slug, id: sponsor.id, visible: sponsor.active ? "0" : "1" }} label={sponsor.active ? "Hide publicly" : "Show publicly"} className={sponsor.active ? secondaryButtonClass : smallButtonClass} confirm={sponsor.active ? `Hide ${sponsor.name} from public pages? Its record will be preserved.` : `Show ${sponsor.name} on public pages again?`} /><InlineAction action={deleteSponsorAction} fields={{ chapter: slug, id: sponsor.id }} label="Remove permanently" className={dangerButtonClass} confirm={`Permanently remove ${sponsor.name}? Use Hide publicly if you may need the record later.`} /></div>
              </>
              </div>
          ))}
        </div>
        <div className="mt-6 border-t-2 border-brand-pale pt-5">
          <h3 className="font-bold">Add sponsor</h3>
          <ActionForm action={saveSponsorAction} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" resetOnSuccess>
            <input type="hidden" name="chapter" value={slug} />
            <Field label="Sponsor name" required><Input name="name" required maxLength={200} /></Field>
            <Field label="Tier"><Select name="tier" defaultValue="Supporter">{sponsorTierNames().map((tier) => <option key={tier}>{tier}</option>)}</Select></Field>
            <Field label="Amount / level"><Input name="amount" maxLength={100} /></Field>
            <Field label="Display order"><Input name="sortOrder" type="number" defaultValue="0" min="0" /></Field>
            <Field label="Logo path or URL"><Input name="logo" maxLength={300} placeholder="/images/sponsors/logo.png" /></Field>
            <Field label="Website"><Input name="url" type="url" maxLength={300} placeholder="https://" /></Field>
            <Field label="Notes" className="sm:col-span-2"><Input name="notes" maxLength={1000} /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton>Add sponsor</SubmitButton></div>
          </ActionForm>
        </div>
      </Card>

      <Card title="Special awards">
        <p className="mb-5 text-sm font-light">Create named awards, record donors, describe the criteria, and assign approved judges. Assigned judges will see their awards on their dashboard.</p>
        <div className="space-y-6">
          {awards.map((award) => (
            <div key={award.id} className="border-2 border-brand-pale p-4">
              <>
              <ActionForm action={saveSpecialAwardAction} className="grid gap-4 sm:grid-cols-2">
                <input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={award.id} />
                <Field label="Award name" required><Input name="name" defaultValue={award.name} required maxLength={200} /></Field>
                <Field label="Donor / sponsor"><Input name="donor" defaultValue={award.donor} maxLength={200} /></Field>
                <Field label="Display order"><Input name="sortOrder" type="number" defaultValue={award.sort_order} min="0" /></Field>
                <Field label="Description / criteria"><Textarea name="description" defaultValue={award.description} rows={3} maxLength={2000} /></Field>
                <div className="flex items-end gap-2 sm:col-span-2"><SubmitButton className={secondaryButtonClass}>Save award</SubmitButton></div>
              </ActionForm>
                <InlineAction action={deleteSpecialAwardAction} fields={{ chapter: slug, id: award.id }} label="Remove award" className={dangerButtonClass} confirm={`Remove ${award.name}?`} />
              </>
              <div className="mt-4 border-t border-brand-pale pt-4">
                <p className="text-sm font-medium">Assigned judges</p>
                {assigned(award.id).length > 0 ? <ul className="mt-2 space-y-1 text-sm">{assigned(award.id).map((judge) => <li key={judge.judge_registration_id} className="flex items-center justify-between gap-3"><span>{judge.name}{judge.institution ? ` · ${judge.institution}` : ""}</span><InlineAction action={removeSpecialAwardJudgeAction} fields={{ chapter: slug, awardId: award.id, judgeId: judge.judge_registration_id }} label="Remove" className={smallButtonClass} /></li>)}</ul> : <p className="mt-2 text-sm font-light">No judges assigned yet.</p>}
                {judges.length > 0 && <ActionForm action={assignSpecialAwardJudgeAction} className="mt-3 flex flex-wrap items-end gap-3"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="awardId" value={award.id} /><Field label="Add approved judge"><Select name="judgeId" defaultValue="">{judges.map((judge) => <option key={judge.id} value={judge.id}>{judge.name} · {judge.institution}</option>)}</Select></Field><SubmitButton className={smallButtonClass}>Assign judge</SubmitButton></ActionForm>}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6 border-t-2 border-brand-pale pt-5">
          <h3 className="font-bold">Add special award</h3>
          <ActionForm action={saveSpecialAwardAction} className="mt-4 grid gap-4 sm:grid-cols-2" resetOnSuccess>
            <input type="hidden" name="chapter" value={slug} />
            <Field label="Award name" required><Input name="name" required maxLength={200} placeholder="Best Environmental Research" /></Field>
            <Field label="Donor / sponsor"><Input name="donor" maxLength={200} /></Field>
            <Field label="Display order"><Input name="sortOrder" type="number" defaultValue="0" min="0" /></Field>
            <Field label="Description / criteria"><Textarea name="description" rows={3} maxLength={2000} /></Field>
            <div className="sm:col-span-2"><SubmitButton>Add special award</SubmitButton></div>
          </ActionForm>
        </div>
        <div className="mt-6 border-t-2 border-brand-pale pt-5">
          <h3 className="font-bold">Award export</h3>
          <p className="mt-1 text-sm font-light">The backend can export award and judging-result data as CSV for review. Canva/PDF template generation is not enabled yet.</p>
          <button type="button" disabled className="mt-3 cursor-not-allowed border-2 border-brand-pale px-4 py-2 text-sm font-medium text-ink-soft">Export awards (work in progress)</button>
        </div>
      </Card>
      <Card title="Finalist feedback reports">
        <p className="mb-4 text-sm font-light">Generate a deterministic draft from submitted rubric scores and judge comments. Review and edit every report before releasing it to students.</p>
        <div className="mb-5 flex flex-wrap gap-3">
          <ActionForm action={generateAllFeedbackReportsAction}>
            <input type="hidden" name="chapter" value={slug} />
            <SubmitButton className={secondaryButtonClass} confirm="Regenerate drafts for every selected finalist? Existing drafts will be replaced, but released reports will remain released.">Generate all finalist drafts</SubmitButton>
          </ActionForm>
        </div>
        <div className="space-y-5">
          {feedbackReports.length === 0 ? <p className="text-sm font-light">No reports generated yet.</p> : feedbackReports.map((report) => (
            <div key={report.id} className="border-2 border-brand-pale p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div><p className="font-medium">{report.project_code ?? "Project"} · {report.project_title}</p><p className="text-xs uppercase text-ink-soft">{report.status === "released" ? "Released to student" : "Draft · not visible to student"}</p></div>
                <ActionForm action={releaseFeedbackReportAction}><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={report.id} /><SubmitButton className={report.status === "released" ? smallButtonClass : secondaryButtonClass} confirm="Release this reviewed feedback report to the finalist student?">{report.status === "released" ? "Release again" : "Release to student"}</SubmitButton></ActionForm>
              </div>
              <ActionForm action={saveFeedbackReportAction} className="grid gap-3 lg:grid-cols-2">
                <input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={report.id} />
                <Field label="Strengths" hint="One point per line"><Textarea name="strengths" defaultValue={report.strengths} rows={4} /></Field>
                <Field label="Improvement suggestions" hint="One point per line"><Textarea name="improvements" defaultValue={report.improvements} rows={4} /></Field>
                <Field label="Rubric summary" hint="Scores and rubric areas"><Textarea name="rubricSummary" defaultValue={report.rubric_summary} rows={5} /></Field>
                <Field label="Judge comments" hint="Review for privacy and clarity before release"><Textarea name="judgeComments" defaultValue={report.judge_comments} rows={5} /></Field>
                <Field label="Admin note" className="lg:col-span-2"><Textarea name="adminNote" defaultValue={report.admin_note} rows={2} /></Field>
                <div className="lg:col-span-2"><SubmitButton className={smallButtonClass}>Save report edits</SubmitButton></div>
              </ActionForm>
            </div>
          ))}
        </div>
        {projects.length > 0 && <ActionForm action={generateFeedbackReportAction} className="mt-5 flex flex-wrap items-end gap-3 border-t-2 border-brand-pale pt-5"><input type="hidden" name="chapter" value={slug} /><Field label="Generate one finalist draft"><Select name="projectId" required defaultValue=""><option value="">Choose a project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.code ?? "Project"} · {project.title}</option>)}</Select></Field><SubmitButton className={smallButtonClass}>Generate draft</SubmitButton></ActionForm>}
      </Card>
      <Card title="Canva certificate template">
        <p className="mb-4 text-sm font-light">Canva setup is optional during registration. You can finish it later, when you are ready to create certificates. NJSRS uses a Canva design or Brand Template link; do not upload a Canva file.</p>
        <details className="mb-5 border-2 border-brand-pale bg-brand-pale/20 p-4">
          <summary className="cursor-pointer font-medium text-brand">Show Canva setup instructions</summary>
          <div className="mt-4 space-y-4 text-sm font-light">
            <div>
              <p className="font-medium">1. Create the certificate in Canva</p>
              <p>Create the design in Canva and add text fields using Bulk Create → Labels. The field names must match these exactly:</p>
              <code className="mt-2 block whitespace-pre-wrap rounded border border-brand-pale bg-white p-3 text-xs">student_name{`\n`}school_name{`\n`}project_title{`\n`}award_title{`\n`}placement{`\n`}event_date</code>
              <p className="mt-2">Use your own certificate layout. When ready, publish it as a Brand Template or use an existing Canva design, then copy its share link.</p>
            </div>
            <div>
              <p className="font-medium">2. Connect Canva to NJSRS</p>
              <p>Save the template link below, then connect the Canva account that owns the design. After authorization, use <span className="font-medium">Check template fields</span> to confirm the fields were found.</p>
            </div>
            <div>
              <p className="font-medium">3. Generate certificates</p>
              <p>After official winners are recorded, click <span className="font-medium">Create certificate batch</span>. Canva processes the files in the background. Refresh the job until the PDFs are ready, then download the numbered ZIP.</p>
            </div>
            <p className="border-l-4 border-brand bg-white px-3 py-2">You do not need to complete any of this now. It can be configured after judging and before certificates are produced.</p>
            <p className="text-xs text-ink-soft">Canva Autofill supports Brand Templates and existing designs. <a className="underline" href="https://www.canva.dev/docs/apps/rest-apis/autofill-guide/" target="_blank" rel="noreferrer">Read Canva’s Autofill guide</a>.</p>
          </div>
        </details>
        <ActionForm action={saveCanvaTemplateAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="chapter" value={slug} />
          <Field label="Canva template/design link" hint="Paste the share link from Canva; do not upload a .canva file."><Input name="templateUrl" type="url" defaultValue={canvaTemplate?.template_url ?? ""} placeholder="https://www.canva.com/design/..." required /></Field>
          <Field label="Canva template ID" hint="Optional now; required before Autofill is enabled. The site extracts it from most /design/ links."><Input name="templateId" defaultValue={canvaTemplate?.template_id ?? ""} placeholder="Template or design ID" /></Field>
          <Field label="Reference type"><Select name="templateKind" defaultValue={canvaTemplate?.template_kind ?? "brand_template"}><option value="brand_template">Brand template</option><option value="design">Existing design</option></Select></Field>
          <Field label="Admin notes"><Input name="notes" defaultValue={canvaTemplate?.notes ?? ""} placeholder="Fields still needed: student_name, award_title..." /></Field>
          <div className="sm:col-span-2 flex flex-wrap gap-3"><SubmitButton className={secondaryButtonClass}>Save Canva template reference</SubmitButton>{canvaTemplate && <InlineAction action={removeCanvaTemplateAction} fields={{ chapter: slug }} label="Remove reference" className={dangerButtonClass} confirm="Remove the saved Canva template reference?" />}</div>
        </ActionForm>
        <p className="mt-4 text-xs font-light text-ink-soft">Current status: {canvaTemplate ? "Reference saved; Canva API Autofill is not enabled yet." : "No Canva template saved."}</p>
      </Card>
      <Card title="Canva connection and certificates">
        <p className="mb-4 text-sm font-light">This section is only needed when you are ready to produce certificates. Connect Canva, verify the template fields, then generate numbered PDF certificates from official winners. Canva jobs run asynchronously, so use “Refresh certificate jobs” while they process.</p>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {canvaConnectionRow ? <><span className="text-sm text-green-700">Canva connected</span><ActionForm action={disconnectCanvaAction}><input type="hidden" name="chapter" value={slug} /><SubmitButton className={dangerButtonClass} confirm="Disconnect Canva from this NJSRS event? Existing generated PDFs will remain stored.">Disconnect Canva</SubmitButton></ActionForm></> : <a className={secondaryButtonClass} href={`/api/admin/${slug}/canva/connect`}>Connect Canva</a>}
          {canvaTemplate?.template_id && canvaConnectionRow && <ActionForm action={inspectCanvaTemplateAction}><input type="hidden" name="chapter" value={slug} /><SubmitButton className={smallButtonClass}>Check template fields</SubmitButton></ActionForm>}
        </div>
        {canvaTemplate?.dataset_error && <p className="mb-4 border-l-4 border-red-700 bg-red-50 px-3 py-2 text-sm text-red-900">{canvaTemplate.dataset_error}</p>}
        {canvaTemplate?.dataset_checked_at && !canvaTemplate.dataset_error && <p className="mb-4 text-xs text-ink-soft">Template fields last checked: {canvaTemplate.dataset_checked_at}. Use the field names from Canva when editing the certificate mapping.</p>}
        <ActionForm action={createCanvaCertificateBatchAction} className="mb-5"><input type="hidden" name="chapter" value={slug} /><SubmitButton className={secondaryButtonClass} disabled={!canvaConnectionRow || !canvaTemplate?.template_id} confirm="Create a Canva certificate job for every official winner and participant?">Create certificate batch</SubmitButton></ActionForm>
        <div className="space-y-3">{canvaBatches.length === 0 ? <p className="text-sm font-light">No certificate batches yet.</p> : canvaBatches.map((batch) => <div key={batch.id} className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand-pale p-3"><div><p className="font-medium">Batch {batch.id.slice(0, 8)} · {batch.completed}/{batch.total} PDFs ready</p><p className={`text-sm ${batch.status === "failed" ? "text-red-700" : batch.status === "ready" ? "text-green-700" : "text-ink-soft"}`}>{batch.status}{batch.error_message ? ` · ${batch.error_message}` : ""}</p></div><div className="flex flex-wrap gap-2"><ActionForm action={syncCanvaCertificateBatchAction}><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="batchId" value={batch.id} /><SubmitButton className={smallButtonClass} disabled={!canvaConnectionRow}>Refresh certificate jobs</SubmitButton></ActionForm>{batch.completed > 0 && <a className={smallButtonClass} href={`/api/admin/${slug}/canva/certificates/${batch.id}`}>Download numbered ZIP</a>}</div></div>)}</div>
      </Card>
      <Card title="Official award winners">
        <p className="mb-5 text-sm font-light">Record the official special, oral, poster, and final winners. These records feed the day-of award sheets and preserve the event results.</p>
        <ActionForm action={saveAwardWinnerAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" resetOnSuccess>
          <input type="hidden" name="chapter" value={slug} />
          <Field label="Award type"><Select name="awardType" defaultValue="special"><option value="special">Special award</option><option value="oral">Category oral</option><option value="poster">Category poster</option><option value="final">Final round</option></Select></Field>
          <Field label="Award title" required><Input name="title" required placeholder="Best Environmental Research" /></Field>
          <Field label="Place"><Select name="placement" defaultValue="1"><option value="1">1st</option><option value="2">2nd</option><option value="3">3rd</option></Select></Field>
          <Field label="Project" required><Select name="projectId" required defaultValue=""><option value="">Choose a project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.code ?? "Project"} · {p.title}</option>)}</Select></Field>
          <Field label="Special award (if applicable)"><Select name="awardId" defaultValue=""><option value="">None</option>{awards.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Field label="Judging round (if applicable)"><Select name="roundId" defaultValue=""><option value="">None</option>{rounds.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea name="notes" rows={2} placeholder="Tie-break, placement, or announcement notes" /></Field>
          <div className="sm:col-span-2 lg:col-span-4"><SubmitButton>Save winner</SubmitButton></div>
        </ActionForm>
        <div className="mt-6 space-y-4">{winners.map((winner) => <div key={winner.id} className="border-2 border-brand-pale p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><span className="text-sm"><span className="font-bold">{winner.title}</span> · {winner.project_code ?? "Project"} · {winner.project_title} <span className="ml-2 text-xs uppercase text-ink-soft">{winner.source === "automatic" ? "Automatically populated" : "Manual"}</span></span><InlineAction action={deleteAwardWinnerAction} fields={{ chapter: slug, id: winner.id }} label="Remove" className={dangerButtonClass} confirm="Remove this official winner record?" /></div><ActionForm action={saveAwardWinnerAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={winner.id} /><Field label="Award type"><Select name="awardType" defaultValue={winner.award_type}><option value="special">Special award</option><option value="oral">Category oral</option><option value="poster">Category poster</option><option value="final">Final round</option></Select></Field><Field label="Place"><Select name="placement" defaultValue={String(winner.placement ?? 1)}><option value="1">1st</option><option value="2">2nd</option><option value="3">3rd</option></Select></Field><Field label="Award title"><Input name="title" defaultValue={winner.title} required /></Field><Field label="Project"><Select name="projectId" defaultValue={winner.project_id} required>{projects.map((p) => <option key={p.id} value={p.id}>{p.code ?? "Project"} · {p.title}</option>)}</Select></Field><Field label="Special award"><Select name="awardId" defaultValue={winner.award_id ?? ""}><option value="">None</option>{awards.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field><Field label="Judging round"><Select name="roundId" defaultValue={winner.round_id ?? ""}><option value="">None</option>{rounds.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field><Field label="Notes" className="sm:col-span-2"><Textarea name="notes" defaultValue={winner.notes} rows={2} /></Field><div className="self-end"><SubmitButton className={smallButtonClass}>Save manual edit</SubmitButton></div></ActionForm></div>)}</div>
      </Card>
    </div>
  );
}
