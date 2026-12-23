"use server";

import { revalidatePath } from "next/cache";
import { all, audit, first, newId, run } from "@/lib/db";
import { adminForChapter } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { JUDGING_CRITERIA } from "@/lib/judging";
import { finalizeAutomaticWinnersIfReady } from "@/lib/awards";
import { isDatePastInEastern } from "@/lib/chapters";
import { type ActionState, bool, str, text } from "@/lib/form";

export async function createJudgingRoundAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage this chapter." };
  const name = str(fd, "name", 120);
  const format = str(fd, "format");
  if (!name) return { error: "Enter a round name." };
  if (!["preliminary", "oral", "poster", "final"].includes(format)) return { error: "Choose a valid judging format." };
  if (format === "preliminary" || format === "poster" || format === "final") {
    const existing = await first<{ id: string }>("SELECT id FROM judging_rounds WHERE chapter_slug = ? AND format = ? LIMIT 1", chapter, format);
    if (existing) return { error: `Only one ${format === "preliminary" ? "preliminary review" : format === "poster" ? "poster judging" : "final round"} is allowed for the event.` };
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
  const roomCategory = roundFormat?.format === "poster" ? "__ALL_POSTER__" : roundFormat?.format === "final" ? "__ALL_FINAL__" : roundFormat?.format === "preliminary" ? "" : category?.category ?? "";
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

export async function removeJudgeAssignmentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage judging assignments." };
  const assignmentId = str(fd, "assignmentId");
  const assignment = await first<{ project_id: string; judge_registration_id: string }>("SELECT a.project_id, a.judge_registration_id FROM judge_assignments a JOIN judging_rounds r ON r.id = a.round_id WHERE a.id = ? AND r.chapter_slug = ?", assignmentId, chapter);
  if (!assignment) return { error: "That assignment was not found." };
  await run("DELETE FROM judge_assignments WHERE id = ?", assignmentId);
  await audit(ctx.user.id, chapter, "judging.assignment.remove", assignment.project_id, `judge ${assignment.judge_registration_id}`);
  revalidatePath(`/admin/${chapter}/judging`);
  return { message: "Assignment removed.", ok: Date.now() };
}

/** Fill missing main-round assignments with a balanced rotation. Existing assignments are preserved. */
export async function autoAssignMainRoundAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage judging assignments." };
  const roundId = str(fd, "roundId");
  const requested = Math.min(5, Math.max(1, Number(str(fd, "judgesPerProject")) || 3));
  const round = await first<{ id: string; format: string }>("SELECT id, format FROM judging_rounds WHERE id = ? AND chapter_slug = ?", roundId, chapter);
  if (!round || !["oral", "poster", "final"].includes(round.format)) return { error: "Choose an oral, poster, or final round." };
  const judges = await all<{ id: string }>("SELECT id FROM registrations WHERE chapter_slug = ? AND role = 'judge' AND status = 'approved' ORDER BY id", chapter);
  if (judges.length < requested) return { error: `You requested ${requested} judges per project, but only ${judges.length} approved judges are available.` };
  const projects = await all<{ id: string; category: string }>(
    `SELECT DISTINCT p.id, COALESCE(NULLIF(p.focus, ''), NULLIF(p.category_preference, ''), '') AS category
     FROM projects p JOIN registrations r ON r.project_id = p.id AND r.role = 'student'
     WHERE p.chapter_slug = ? AND r.status = 'approved' AND r.fair_selected = 1
     ORDER BY category, p.project_code, p.title`, chapter
  );
  if (!projects.length) return { error: "No fair-selected projects are available for this round yet." };
  const existing = await all<{ project_id: string; judge_registration_id: string; n: number }>("SELECT project_id, judge_registration_id, COUNT(*) OVER (PARTITION BY judge_registration_id) AS n FROM judge_assignments WHERE round_id = ?", roundId);
  const loads = new Map(judges.map((judge) => [judge.id, 0]));
  const assigned = new Set(existing.map((item) => `${item.project_id}:${item.judge_registration_id}`));
  for (const item of existing) loads.set(item.judge_registration_id, Math.max(loads.get(item.judge_registration_id) ?? 0, item.n));
  let created = 0;
  for (const project of projects) {
    const current = new Set(existing.filter((item) => item.project_id === project.id).map((item) => item.judge_registration_id));
    const candidates = judges.filter((judge) => !current.has(judge.id)).sort((a, b) => (loads.get(a.id) ?? 0) - (loads.get(b.id) ?? 0) || a.id.localeCompare(b.id));
    const roomCategory = round.format === "poster" ? "__ALL_POSTER__" : round.format === "final" ? "__ALL_FINAL__" : project.category;
    const room = await first<{ room: string; session_label: string }>("SELECT room, session_label FROM judging_room_assignments WHERE round_id = ? AND category = ?", roundId, roomCategory);
    for (const judge of candidates.slice(0, Math.max(0, requested - current.size))) {
      if (assigned.has(`${project.id}:${judge.id}`)) continue;
      await run("INSERT INTO judge_assignments (id, round_id, judge_registration_id, project_id, room, session_label, order_index) VALUES (?, ?, ?, ?, ?, ?, ?)", newId(), roundId, judge.id, project.id, room?.room ?? "", room?.session_label ?? "", 0);
      assigned.add(`${project.id}:${judge.id}`); loads.set(judge.id, (loads.get(judge.id) ?? 0) + 1); created++;
    }
  }
  await audit(ctx.user.id, chapter, "judging.assignment.auto", roundId, `${created} assignments; ${requested} judges per project`);
  revalidatePath(`/admin/${chapter}/judging`);
  return { message: `${created} assignments created. Existing assignments were preserved.`, ok: Date.now() };
}

/** Build a balanced asynchronous preliminary-review panel. No rooms, proctors, or event attendance are involved. */
export async function buildPreliminaryAssignmentsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage this chapter." };
  const roundId = str(fd, "roundId");
  const requested = Math.min(5, Math.max(1, Number(str(fd, "judgesPerProject")) || 2));
  const round = await first<{ id: string; format: string }>("SELECT id, format FROM judging_rounds WHERE id = ? AND chapter_slug = ?", roundId, chapter);
  if (!round || round.format !== "preliminary") return { error: "Choose a preliminary review round." };
  const judges = await all<{ id: string }>("SELECT id FROM registrations WHERE chapter_slug = ? AND role = 'judge' AND status = 'approved' ORDER BY id", chapter);
  const projects = await all<{ id: string }>(`SELECT p.id FROM projects p WHERE p.chapter_slug = ? AND EXISTS (SELECT 1 FROM registrations r WHERE r.project_id = p.id AND r.role = 'student' AND r.status = 'approved') ORDER BY p.project_code, p.title`, chapter);
  if (!judges.length || !projects.length) return { error: "You need approved judges and approved student projects first." };
  const target = Math.min(requested, judges.length);
  let created = 0;
  for (let projectIndex = 0; projectIndex < projects.length; projectIndex++) {
    for (let slot = 0; slot < target; slot++) {
      const judge = judges[(projectIndex * target + slot) % judges.length];
      try {
        await run("INSERT INTO judge_assignments (id, round_id, judge_registration_id, project_id, room, session_label, order_index) VALUES (?, ?, ?, ?, '', 'Preliminary review', ?)", newId(), roundId, judge.id, projects[projectIndex].id, projectIndex);
        created++;
      } catch { /* Existing assignments are intentionally preserved when rebuilding. */ }
    }
  }
  await audit(ctx.user.id, chapter, "judging.preliminary.build", roundId, `${created} assignments; ${target} judges per project`);
  revalidatePath(`/admin/${chapter}/judging`);
  return { message: `${created} preliminary assignments created. Existing assignments were preserved.`, ok: Date.now() };
}

export async function submitJudgeScoreAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user?.emailVerified) return { error: "Please log in and verify your email first." };
  const assignmentId = str(fd, "assignmentId");
  const assignment = await first<{ id: string; project_id: string; chapter_slug: string; format: string; preliminary_end: string | null; scoring_status: string | null; judge_attendance_status: string | null; soa_completed_at: string | null }>(
    `SELECT a.id, a.project_id, j.chapter_slug, j.format, c.preliminary_judging_end AS preliminary_end, pa.scoring_status, jec.attendance_status AS judge_attendance_status,
            (SELECT sr.soa_completed_at FROM registrations sr WHERE sr.project_id = a.project_id AND sr.role = 'student' LIMIT 1) AS soa_completed_at
     FROM judge_assignments a JOIN judging_rounds j ON j.id = a.round_id JOIN chapters c ON c.slug = j.chapter_slug
     JOIN registrations r ON r.id = a.judge_registration_id
     LEFT JOIN proctor_assignments pa ON pa.round_id = a.round_id AND pa.room = a.room AND pa.active = 1
     LEFT JOIN event_checkins jec ON jec.registration_id = r.id AND jec.chapter_slug = j.chapter_slug
     LEFT JOIN projects p ON p.id = a.project_id
     WHERE a.id = ? AND r.user_id = ? AND r.status = 'approved'
       AND (j.format = 'preliminary' OR pa.category = COALESCE(p.focus_other, p.focus, '') OR (pa.category = '__ALL_POSTER__' AND j.format = 'poster') OR (pa.category = '__ALL_FINAL__' AND j.format = 'final'))
       AND (j.format = 'preliminary' OR NOT EXISTS (SELECT 1 FROM registrations sr JOIN event_checkins sec ON sec.registration_id = sr.id AND sec.chapter_slug = j.chapter_slug WHERE sr.project_id = a.project_id AND sr.role = 'student' AND sec.attendance_status = 'absent'))`,
    assignmentId, user.id
  );
  if (!assignment) return { error: "That judging assignment is not available." };
  if (!bool(fd, "soaReviewed")) return { error: "Review the non-identifying SOA summary and consider student independence before saving a score." };
  if (!assignment.soa_completed_at) return { error: "This project does not have a completed SOA yet. Ask the event team to resolve it before scoring." };
  if (assignment.format === "preliminary" && isDatePastInEastern(assignment.preliminary_end)) return { error: "The preliminary review deadline has passed." };
  if (assignment.format !== "preliminary" && assignment.scoring_status !== "open") return { error: assignment.judge_attendance_status === "absent" ? "You are marked absent for this round and cannot score." : "Scoring is not open for this room yet, or the proctor has already ended the scoring period." };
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

/** Emergency/admin entry for paper score sheets when a judge cannot submit online. */
export async function adminManualScoreAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to enter scores." };
  const assignmentId = str(fd, "assignmentId");
  const assignment = await first<{ id: string; chapter_slug: string }>("SELECT a.id, jr.chapter_slug FROM judge_assignments a JOIN judging_rounds jr ON jr.id = a.round_id WHERE a.id = ? AND jr.chapter_slug = ?", assignmentId, chapter);
  if (!assignment) return { error: "That judging assignment was not found." };
  const scores: Record<string, number> = {};
  for (const [key] of JUDGING_CRITERIA) {
    const score = Number(str(fd, `score_${key}`));
    if (!Number.isInteger(score) || score < 1 || score > 5) return { error: "Give every rubric category a score from 1 to 5." };
    scores[key] = score;
  }
  const rankChoice = Number(str(fd, "rankChoice"));
  await run(`INSERT INTO judge_scores (id, assignment_id, scores, comments, rank_choice) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(assignment_id) DO UPDATE SET scores = excluded.scores, comments = excluded.comments, rank_choice = excluded.rank_choice, updated_at = unixepoch(), submitted_at = unixepoch()`,
    newId(), assignmentId, JSON.stringify(scores), text(fd, "comments", 5000), Number.isInteger(rankChoice) && rankChoice > 0 ? rankChoice : null);
  await audit(ctx.user.id, chapter, "judging.score.manual_admin", assignmentId, "Entered from paper/offline score sheet");
  revalidatePath(`/admin/${chapter}/judging`);
  return { message: "Manual score saved." };
}

export async function setProctorScoringStateAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user?.emailVerified) return { error: "Please log in and verify your email first." };
  const chapter = str(fd, "chapter");
  const assignmentId = str(fd, "assignmentId");
  const assignment = await first<{ id: string; round_id: string; room: string; category: string; scoring_status: string }>(`SELECT pa.id, pa.round_id, pa.room, pa.category, pa.scoring_status FROM proctor_assignments pa JOIN proctors p ON p.id = pa.proctor_id WHERE pa.id = ? AND pa.chapter_slug = ? AND p.user_id = ? AND p.status = 'active' AND pa.active = 1`, assignmentId, chapter, user.id);
  if (!assignment) return { error: "You are not assigned to this proctor room." };
  const state = str(fd, "state");
  if (state === "open") {
    if (assignment.scoring_status === "closed") return { error: "This scoring period has ended and cannot be reopened." };
    await run("UPDATE proctor_assignments SET scoring_status = 'open', scoring_open_at = CURRENT_TIMESTAMP, scoring_started_by = ? WHERE id = ?", user.id, assignment.id);
    await audit(user.id, chapter, "judging.scoring.open", assignment.id);
    revalidatePath(`/dashboard/${chapter}`); return { message: "Scoring is now open for this room." };
  }
  if (state !== "closed") return { error: "Choose a valid scoring action." };
  if (assignment.scoring_status !== "open") return { error: "Scoring is not currently open." };
  const pending = await first<{ n: number }>(`SELECT COUNT(DISTINCT ja.judge_registration_id) AS n FROM judge_assignments ja JOIN judging_rounds jr ON jr.id = ja.round_id JOIN projects p ON p.id = ja.project_id LEFT JOIN judge_scores js ON js.assignment_id = ja.id LEFT JOIN event_checkins ec ON ec.registration_id = ja.judge_registration_id AND ec.chapter_slug = ? WHERE ja.round_id = ? AND ja.room = ? AND COALESCE(ec.attendance_status, 'present') != 'absent' AND js.id IS NULL AND (COALESCE(p.focus_other, p.focus, '') = ? OR (jr.format = 'poster' AND ? = '__ALL_POSTER__') OR (jr.format = 'final' AND ? = '__ALL_FINAL__'))`, chapter, assignment.round_id, assignment.room, assignment.category, assignment.category, assignment.category);
  if ((pending?.n ?? 0) > 0) return { error: `${pending!.n} present judge score${pending!.n === 1 ? " is" : "s are"} still missing. Do not end judging until every present judge has submitted.` };
  await run("UPDATE proctor_assignments SET scoring_status = 'closed', scoring_closed_at = CURRENT_TIMESTAMP, scoring_closed_by = ? WHERE id = ?", user.id, assignment.id);
  const finalized = await finalizeAutomaticWinnersIfReady(chapter, assignment.round_id);
  if (finalized.ready) {
    revalidatePath(`/admin/${chapter}/awards`);
    revalidatePath(`/admin/${chapter}/day-of`);
  }
  await audit(user.id, chapter, "judging.scoring.close", assignment.id);
  revalidatePath(`/dashboard/${chapter}`); return { message: "Scoring is closed. Judges can no longer submit scores for this room." };
}

export async function submitTieBreakVoteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user?.emailVerified) return { error: "Please log in and verify your email first." };
  const chapter = str(fd, "chapter");
  const roundId = str(fd, "roundId");
  const tieGroup = str(fd, "tieGroup", 500);
  const winnerProjectId = str(fd, "winnerProjectId");
  const judge = await first<{ id: string; attendance_status: string | null }>("SELECT r.id, ec.attendance_status FROM registrations r LEFT JOIN event_checkins ec ON ec.registration_id = r.id AND ec.chapter_slug = r.chapter_slug WHERE r.user_id = ? AND r.chapter_slug = ? AND r.role = 'judge' AND r.status = 'approved'", user.id, chapter);
  if (!judge) return { error: "Only an approved judge can submit this tie-break vote." };
  if (judge.attendance_status === "absent") return { error: "You are marked absent and cannot submit a tie-break vote." };
  const projectIds = tieGroup.split("|").filter(Boolean);
  if (!projectIds.includes(winnerProjectId)) return { error: "Choose one of the tied projects." };
  const assigned = await first<{ id: string }>(`SELECT id FROM judge_assignments WHERE round_id = ? AND judge_registration_id = ? AND project_id IN (${projectIds.map(() => "?").join(",")}) LIMIT 1`, roundId, judge.id, ...projectIds);
  if (!assigned) return { error: "You can only vote on a tie involving a project you judged." };
  await run("INSERT INTO tie_break_votes (id, chapter_slug, round_id, tie_group, judge_registration_id, winner_project_id) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(round_id, tie_group, judge_registration_id) DO UPDATE SET winner_project_id = excluded.winner_project_id, created_at = CURRENT_TIMESTAMP", newId(), chapter, roundId, tieGroup, judge.id, winnerProjectId);
  const finalized = await finalizeAutomaticWinnersIfReady(chapter, roundId);
  await audit(user.id, chapter, "judging.tie.vote", roundId, winnerProjectId);
  revalidatePath(`/dashboard/${chapter}`);
  revalidatePath(`/admin/${chapter}/judging`);
  if (finalized.ready) { revalidatePath(`/admin/${chapter}/awards`); revalidatePath(`/admin/${chapter}/day-of`); }
  return { message: "Tie-break vote recorded." };
}
