import "server-only";
import { all, first } from "@/lib/db";

export type Proctor = { id: string; user_id: string; chapter_slug: string; status: string; first_name: string; last_name: string; email: string };
export type ProctorAssignment = { id: string; round_id: string; round_name: string; format: string; category: string; room: string; expected_minutes: number; proctor_id: string; proctor_name: string; scoring_status?: string };
export type ProctorPresenter = { project_id: string; project_code: string | null; project_title: string; source_url: string | null; presenter_index: number; status: string; judge_count: number; scored_count: number; student_registration_id: string | null };

export async function getProctorForUser(userId: string, chapterSlug: string): Promise<Proctor | null> {
  return first<Proctor>(`SELECT p.id, p.user_id, p.chapter_slug, p.status, u.first_name, u.last_name, u.email
    FROM proctors p JOIN users u ON u.id = p.user_id WHERE p.user_id = ? AND p.chapter_slug = ? AND p.status = 'active'`, userId, chapterSlug);
}

export async function getUserProctorChapters(userId: string): Promise<{ chapter_slug: string; chapter_name: string; chapter_short_name: string }[]> {
  return all(`SELECT p.chapter_slug, c.name AS chapter_name, c.short_name AS chapter_short_name FROM proctors p JOIN chapters c ON c.slug = p.chapter_slug WHERE p.user_id = ? AND p.status = 'active' ORDER BY c.event_date`, userId);
}

export async function listProctors(slug: string): Promise<Proctor[]> {
  return all<Proctor>(`SELECT p.id, p.user_id, p.chapter_slug, p.status, u.first_name, u.last_name, u.email FROM proctors p JOIN users u ON u.id = p.user_id WHERE p.chapter_slug = ? ORDER BY u.last_name, u.first_name`, slug);
}

export async function listProctorAssignments(slug: string): Promise<ProctorAssignment[]> {
  return all<ProctorAssignment>(`SELECT pa.id, pa.round_id, jr.name AS round_name, jr.format, pa.category, pa.room, pa.expected_minutes, pa.scoring_status, p.id AS proctor_id, u.first_name || ' ' || u.last_name AS proctor_name
    FROM proctor_assignments pa JOIN judging_rounds jr ON jr.id = pa.round_id JOIN proctors p ON p.id = pa.proctor_id JOIN users u ON u.id = p.user_id
    WHERE pa.chapter_slug = ? AND pa.active = 1 ORDER BY jr.created_at, pa.category, proctor_name`, slug);
}

export async function getProctorAssignmentForUser(userId: string, slug: string): Promise<ProctorAssignment | null> {
  return first<ProctorAssignment>(`SELECT pa.id, pa.round_id, jr.name AS round_name, jr.format, pa.category, pa.room, pa.expected_minutes, pa.scoring_status, p.id AS proctor_id, u.first_name || ' ' || u.last_name AS proctor_name
    FROM proctor_assignments pa JOIN judging_rounds jr ON jr.id = pa.round_id JOIN proctors p ON p.id = pa.proctor_id JOIN users u ON u.id = p.user_id
    WHERE pa.chapter_slug = ? AND p.user_id = ? AND pa.active = 1 ORDER BY jr.created_at DESC LIMIT 1`, slug, userId);
}

export async function listProctorPresenters(assignmentId: string): Promise<ProctorPresenter[]> {
  return all<ProctorPresenter>(`SELECT p.id AS project_id, p.project_code, p.title AS project_title,
    (SELECT d.source_url FROM documents d JOIN document_requirements dr ON dr.id = d.requirement_id JOIN registrations sr2 ON sr2.id = d.registration_id WHERE sr2.project_id = p.id AND sr2.role = 'student' AND dr.kind = 'presentation' AND d.status != 'superseded' ORDER BY d.created_at DESC LIMIT 1) AS source_url,
    ROW_NUMBER() OVER (ORDER BY ja.order_index, p.project_code, p.title) - 1 AS presenter_index,
    COALESCE(pp.status, 'waiting') AS status, COUNT(DISTINCT ja.judge_registration_id) AS judge_count, COUNT(DISTINCT CASE WHEN js.submitted_at IS NOT NULL THEN ja.judge_registration_id END) AS scored_count,
    MIN(sr.id) AS student_registration_id
    FROM proctor_assignments pa JOIN judging_rounds jr ON jr.id = pa.round_id JOIN judge_assignments ja ON ja.round_id = pa.round_id AND ja.room = pa.room
    JOIN projects p ON p.id = ja.project_id
    LEFT JOIN proctor_sessions ps ON ps.assignment_id = pa.id
    LEFT JOIN proctor_presenter_progress pp ON pp.session_id = ps.id AND pp.project_id = p.id
    LEFT JOIN judge_scores js ON js.assignment_id = ja.id
    LEFT JOIN registrations sr ON sr.project_id = p.id AND sr.role = 'student'
    WHERE pa.id = ? AND (COALESCE(p.focus_other, p.focus, '') = pa.category OR (pa.category = '__ALL_POSTER__' AND jr.format = 'poster') OR (pa.category = '__ALL_FINAL__' AND jr.format = 'final'))
      AND NOT EXISTS (SELECT 1 FROM registrations absent_sr JOIN event_checkins absent_ec ON absent_ec.registration_id = absent_sr.id AND absent_ec.chapter_slug = pa.chapter_slug WHERE absent_sr.project_id = p.id AND absent_sr.role = 'student' AND absent_ec.attendance_status = 'absent')
    GROUP BY p.id, p.project_code, p.title, pp.status, ja.order_index`, assignmentId);
}

export async function getProctorSession(assignmentId: string) {
  return first<{ id: string; current_project_id: string | null; current_index: number; phase: string; started_at: string | null; stopped_at: string | null }>("SELECT id, current_project_id, current_index, phase, started_at, stopped_at FROM proctor_sessions WHERE assignment_id = ?", assignmentId);
}
