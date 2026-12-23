import "server-only";
import { all, first, parseJSON } from "@/lib/db";
import { JUDGING_CRITERIA } from "@/lib/judging";

export type FeedbackReport = {
  id: string;
  chapter_slug: string;
  project_id: string;
  project_title: string;
  project_code: string | null;
  status: "draft" | "released";
  strengths: string;
  improvements: string;
  rubric_summary: string;
  judge_comments: string;
  admin_note: string;
  updated_at: string;
  released_at: string | null;
};

type ScoreRow = { scores: string; comments: string; attendance_status: string | null };

export async function listFeedbackReports(chapter: string): Promise<FeedbackReport[]> {
  return all<FeedbackReport>(
    `SELECT f.*, p.title AS project_title, p.project_code
     FROM feedback_reports f JOIN projects p ON p.id = f.project_id
     WHERE f.chapter_slug = ? ORDER BY p.project_code, p.title`,
    chapter
  );
}

export async function getReleasedFeedbackReport(chapter: string, projectId: string): Promise<FeedbackReport | null> {
  return first<FeedbackReport>(
    `SELECT f.*, p.title AS project_title, p.project_code
     FROM feedback_reports f JOIN projects p ON p.id = f.project_id
     WHERE f.chapter_slug = ? AND f.project_id = ? AND f.status = 'released'`,
    chapter,
    projectId
  );
}

export async function buildFeedbackDraft(chapter: string, projectId: string) {
  const project = await first<{ id: string; title: string; project_code: string | null }>(
    `SELECT p.id, p.title, p.project_code FROM projects p
     WHERE p.id = ? AND p.chapter_slug = ? AND EXISTS (
       SELECT 1 FROM registrations r WHERE r.project_id = p.id AND r.role = 'student'
       AND r.status = 'approved' AND r.fair_selected = 1
     )`,
    projectId,
    chapter
  );
  if (!project) return null;
  const rows = await all<ScoreRow>(
    `SELECT js.scores, js.comments, ec.attendance_status
     FROM judge_scores js
     JOIN judge_assignments ja ON ja.id = js.assignment_id
     JOIN judging_rounds jr ON jr.id = ja.round_id
     LEFT JOIN event_checkins ec ON ec.registration_id = ja.judge_registration_id AND ec.chapter_slug = jr.chapter_slug
     WHERE jr.chapter_slug = ? AND ja.project_id = ?
     ORDER BY js.submitted_at`,
    chapter,
    projectId
  );
  const present = rows.filter((row) => row.attendance_status !== "absent");
  const criterionRows = JUDGING_CRITERIA.map(([key, label]) => {
    const values = present.map((row) => parseJSON<Record<string, number>>(row.scores, {})[key]).filter((value): value is number => Number.isFinite(value));
    const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    return { key, label, average, count: values.length };
  });
  const scored = criterionRows.filter((row) => row.average !== null);
  const top = [...scored].sort((a, b) => (b.average ?? 0) - (a.average ?? 0)).slice(0, 3);
  const low = [...scored].sort((a, b) => (a.average ?? 0) - (b.average ?? 0)).slice(0, 3);
  const strengths = top.length
    ? top.map((row) => `${row.label} (${row.average!.toFixed(1)}/5)`).join("\n")
    : "No complete rubric scores are available yet.";
  const improvements = low.length
    ? low.map((row) => `${row.label} (${row.average!.toFixed(1)}/5)`).join("\n")
    : "No improvement areas are available yet.";
  const rubricSummary = scored.length
    ? scored.map((row) => `${row.label}: ${row.average!.toFixed(1)}/5 from ${row.count} judge${row.count === 1 ? "" : "s"}`).join("\n")
    : "No complete rubric scores are available yet.";
  const comments = present.map((row, index) => row.comments.trim() ? `Judge ${index + 1}: ${row.comments.trim()}` : "").filter(Boolean).join("\n\n") || "No judge comments were submitted.";
  return { project, strengths, improvements, rubricSummary, comments };
}
