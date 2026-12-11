"use server";

import { revalidatePath } from "next/cache";
import { audit, first, newId, run } from "@/lib/db";
import { adminForChapter } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { JUDGING_CRITERIA } from "@/lib/judging";
import { type ActionState, str, text } from "@/lib/form";

export async function createJudgingRoundAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage this chapter." };
  const name = str(fd, "name", 120);
  const format = str(fd, "format");
  if (!name) return { error: "Enter a round name." };
  if (!["oral", "poster", "final"].includes(format)) return { error: "Choose a valid judging format." };
  if (format === "poster" || format === "final") {
    const existing = await first<{ id: string }>("SELECT id FROM judging_rounds WHERE chapter_slug = ? AND format = ? LIMIT 1", chapter, format);
    if (existing) return { error: `Only one ${format === "poster" ? "poster judging" : "final round"} is allowed for the event.` };
  }
  try {
    await run("INSERT INTO judging_rounds (id, chapter_slug, name, format) VALUES (?, ?, ?, ?)", newId(), chapter, name, format);
  } catch {
    return { error: "That round name already exists for this chapter." };
  }
  await audit(ctx.user.id, chapter, "judging.round.create", null, `${name} (${format})`);
  revalidatePath(`/admin/${chapter}/judging`);
  return { message: "Judging round created.", ok: Date.now() };
}

export async function createJudgeAssignmentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage this chapter." };
  const roundId = str(fd, "roundId");
  const judgeId = str(fd, "judgeId");
  const projectId = str(fd, "projectId");
  const round = await first<{ id: string }>("SELECT id FROM judging_rounds WHERE id = ? AND chapter_slug = ?", roundId, chapter);
  const judge = await first<{ id: string }>("SELECT id FROM registrations WHERE id = ? AND chapter_slug = ? AND role = 'judge' AND status = 'approved'", judgeId, chapter);
  const project = await first<{ id: string }>("SELECT id FROM projects WHERE id = ? AND chapter_slug = ?", projectId, chapter);
  if (!round || !judge || !project) return { error: "Choose a valid round, approved judge, and project." };
  const category = await first<{ category: string }>("SELECT COALESCE(focus_other, focus, '') AS category FROM projects WHERE id = ?", projectId);
  const roundFormat = await first<{ format: string }>("SELECT format FROM judging_rounds WHERE id = ?", roundId);
  const roomCategory = roundFormat?.format === "poster" ? "__ALL_POSTER__" : roundFormat?.format === "final" ? "__ALL_FINAL__" : category?.category ?? "";
  const configuredRoom = await first<{ room: string; session_label: string }>("SELECT room, session_label FROM judging_room_assignments WHERE round_id = ? AND category = ?", roundId, roomCategory);
  const room = str(fd, "room", 100) || configuredRoom?.room || "";
  const session = str(fd, "session", 100) || configuredRoom?.session_label || "";
  try {
    await run(
      `INSERT INTO judge_assignments (id, round_id, judge_registration_id, project_id, room, session_label, order_index)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      newId(), roundId, judgeId, projectId, room, session, Number(str(fd, "order")) || 0
    );
  } catch {
    return { error: "That judge is already assigned to this project in this round." };
  }
  await audit(ctx.user.id, chapter, "judging.assignment.create", projectId, `judge ${judgeId}`);
  revalidatePath(`/admin/${chapter}/judging`);
  return { message: "Assignment created.", ok: Date.now() };
}

export async function submitJudgeScoreAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user?.emailVerified) return { error: "Please log in and verify your email first." };
  const assignmentId = str(fd, "assignmentId");
  const assignment = await first<{ id: string; chapter_slug: string }>(
    `SELECT a.id, j.chapter_slug FROM judge_assignments a JOIN judging_rounds j ON j.id = a.round_id
     JOIN registrations r ON r.id = a.judge_registration_id WHERE a.id = ? AND r.user_id = ? AND r.status = 'approved'`,
    assignmentId, user.id
  );
  if (!assignment) return { error: "That judging assignment is not available." };
  const scores: Record<string, number> = {};
  for (const [key] of JUDGING_CRITERIA) {
    const score = Number(str(fd, `score_${key}`));
    if (!Number.isInteger(score) || score < 1 || score > 5) return { error: "Give every rubric category a score from 1 to 5." };
    scores[key] = score;
  }
  const rankChoice = Number(str(fd, "rankChoice"));
  await run(
    `INSERT INTO judge_scores (id, assignment_id, scores, comments, rank_choice) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(assignment_id) DO UPDATE SET scores = excluded.scores, comments = excluded.comments, rank_choice = excluded.rank_choice, updated_at = unixepoch(), submitted_at = unixepoch()`,
    newId(), assignmentId, JSON.stringify(scores), text(fd, "comments", 5000), Number.isInteger(rankChoice) && rankChoice > 0 ? rankChoice : null
  );
  await audit(user.id, assignment.chapter_slug, "judging.score.submit", assignmentId);
  revalidatePath(`/dashboard/${assignment.chapter_slug}`);
  return { message: "Evaluation saved.", ok: Date.now() };
}

export async function submitTieBreakVoteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user?.emailVerified) return { error: "Please log in and verify your email first." };
  const chapter = str(fd, "chapter");
  const roundId = str(fd, "roundId");
  const tieGroup = str(fd, "tieGroup", 500);
  const winnerProjectId = str(fd, "winnerProjectId");
  const judge = await first<{ id: string }>("SELECT id FROM registrations WHERE user_id = ? AND chapter_slug = ? AND role = 'judge' AND status = 'approved'", user.id, chapter);
  if (!judge) return { error: "Only an approved judge can submit this tie-break vote." };
  const projectIds = tieGroup.split("|").filter(Boolean);
  if (!projectIds.includes(winnerProjectId)) return { error: "Choose one of the tied projects." };
  const assigned = await first<{ id: string }>(`SELECT id FROM judge_assignments WHERE round_id = ? AND judge_registration_id = ? AND project_id IN (${projectIds.map(() => "?").join(",")}) LIMIT 1`, roundId, judge.id, ...projectIds);
  if (!assigned) return { error: "You can only vote on a tie involving a project you judged." };
  await run("INSERT INTO tie_break_votes (id, chapter_slug, round_id, tie_group, judge_registration_id, winner_project_id) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(round_id, tie_group, judge_registration_id) DO UPDATE SET winner_project_id = excluded.winner_project_id, created_at = CURRENT_TIMESTAMP", newId(), chapter, roundId, tieGroup, judge.id, winnerProjectId);
  await audit(user.id, chapter, "judging.tie.vote", roundId, winnerProjectId);
  revalidatePath(`/dashboard/${chapter}`);
  revalidatePath(`/admin/${chapter}/judging`);
  return { message: "Tie-break vote recorded." };
}
