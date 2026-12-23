"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { audit, first, newId, run } from "@/lib/db";
import { buildFeedbackDraft } from "@/lib/feedback";
import { type ActionState, str, text } from "@/lib/form";

async function ctxFor(fd: FormData) {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  return ctx ? { ctx, chapter } : null;
}

export async function generateFeedbackReportAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const loaded = await ctxFor(fd);
  if (!loaded) return { error: "You don't have permission to manage feedback reports." };
  const projectId = str(fd, "projectId");
  const draft = await buildFeedbackDraft(loaded.chapter, projectId);
  if (!draft) return { error: "Only approved finalist projects with fair selection can receive a feedback report." };
  await run(
    `INSERT INTO feedback_reports (id, chapter_slug, project_id, strengths, improvements, rubric_summary, judge_comments, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(chapter_slug, project_id) DO UPDATE SET strengths = excluded.strengths, improvements = excluded.improvements,
       rubric_summary = excluded.rubric_summary, judge_comments = excluded.judge_comments, updated_at = CURRENT_TIMESTAMP`,
    newId(), loaded.chapter, projectId, draft.strengths, draft.improvements, draft.rubricSummary, draft.comments, loaded.ctx.user.id
  );
  await audit(loaded.ctx.user.id, loaded.chapter, "feedback_report.generate", projectId, "Deterministic rubric report generated");
  revalidatePath(`/admin/${loaded.chapter}/awards`);
  return { message: `Feedback draft generated for ${draft.project.title}. Edit it before releasing it.`, ok: Date.now() };
}

export async function generateAllFeedbackReportsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const loaded = await ctxFor(fd);
  if (!loaded) return { error: "You don't have permission to manage feedback reports." };
  const rows = await first<{ n: number }>(
    `SELECT COUNT(*) AS n FROM projects p WHERE p.chapter_slug = ? AND EXISTS (
      SELECT 1 FROM registrations r WHERE r.project_id = p.id AND r.role = 'student' AND r.status = 'approved' AND r.fair_selected = 1
    )`,
    loaded.chapter
  );
  const finalists = Number(rows?.n ?? 0);
  if (!finalists) return { error: "No selected finalist projects are ready for feedback reports." };
  const projects = await (await import("@/lib/db")).all<{ id: string }>(
    `SELECT p.id FROM projects p WHERE p.chapter_slug = ? AND EXISTS (
      SELECT 1 FROM registrations r WHERE r.project_id = p.id AND r.role = 'student' AND r.status = 'approved' AND r.fair_selected = 1
    )`,
    loaded.chapter
  );
  let generated = 0;
  for (const project of projects) {
    const draft = await buildFeedbackDraft(loaded.chapter, project.id);
    if (!draft) continue;
    await run(
      `INSERT INTO feedback_reports (id, chapter_slug, project_id, strengths, improvements, rubric_summary, judge_comments, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(chapter_slug, project_id) DO UPDATE SET strengths = excluded.strengths, improvements = excluded.improvements,
         rubric_summary = excluded.rubric_summary, judge_comments = excluded.judge_comments, updated_at = CURRENT_TIMESTAMP`,
      newId(), loaded.chapter, project.id, draft.strengths, draft.improvements, draft.rubricSummary, draft.comments, loaded.ctx.user.id
    );
    generated++;
  }
  await audit(loaded.ctx.user.id, loaded.chapter, "feedback_report.generate_all", null, `${generated} finalist reports generated`);
  revalidatePath(`/admin/${loaded.chapter}/awards`);
  return { message: `${generated} finalist feedback draft${generated === 1 ? "" : "s"} generated. Review before release.`, ok: Date.now() };
}

export async function saveFeedbackReportAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const loaded = await ctxFor(fd);
  if (!loaded) return { error: "You don't have permission to manage feedback reports." };
  const id = str(fd, "id");
  const report = await first<{ id: string }>("SELECT id FROM feedback_reports WHERE id = ? AND chapter_slug = ?", id, loaded.chapter);
  if (!report) return { error: "Feedback report not found." };
  await run(
    `UPDATE feedback_reports SET strengths = ?, improvements = ?, rubric_summary = ?, judge_comments = ?, admin_note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?`,
    text(fd, "strengths", 8000), text(fd, "improvements", 8000), text(fd, "rubricSummary", 12000), text(fd, "judgeComments", 12000), text(fd, "adminNote", 4000), id, loaded.chapter
  );
  await audit(loaded.ctx.user.id, loaded.chapter, "feedback_report.save", id, "Feedback report edited");
  revalidatePath(`/admin/${loaded.chapter}/awards`);
  return { message: "Feedback report saved.", ok: Date.now() };
}

export async function releaseFeedbackReportAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const loaded = await ctxFor(fd);
  if (!loaded) return { error: "You don't have permission to release feedback reports." };
  const id = str(fd, "id");
  const report = await first<{ id: string }>("SELECT id FROM feedback_reports WHERE id = ? AND chapter_slug = ?", id, loaded.chapter);
  if (!report) return { error: "Feedback report not found." };
  await run("UPDATE feedback_reports SET status = 'released', released_by = ?, released_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", loaded.ctx.user.id, id, loaded.chapter);
  await audit(loaded.ctx.user.id, loaded.chapter, "feedback_report.release", id, "Feedback report released to finalist");
  revalidatePath(`/admin/${loaded.chapter}/awards`);
  revalidatePath(`/dashboard/${loaded.chapter}`);
  return { message: "Feedback report released to the student portal.", ok: Date.now() };
}
