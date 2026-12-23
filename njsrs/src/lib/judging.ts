import "server-only";
import { all, first, parseJSON } from "@/lib/db";

export const JUDGING_CRITERIA = [
  ["problem", "Identification of the research problem", 5],
  ["scientificThought", "Scientific thought", 5],
  ["creativity", "Creativity and originality", 5],
  ["acknowledgements", "Acknowledgements", 5],
  ["researchDesign", "Research design", 15],
  ["methods", "Methods", 15],
  ["results", "Results", 15],
  ["discussion", "Discussion and conclusions", 15],
  ["references", "References", 5],
  ["communication", "Communication", 15],
] as const;

export type JudgingRound = {
  id: string;
  chapter_slug: string;
  name: string;
  format: "preliminary" | "oral" | "poster" | "final";
  active: number;
};

export type JudgeOption = { id: string; name: string; institution: string; status: string };
export type ProjectOption = { id: string; title: string; code: string | null; category: string; description: string };

export type JudgeAssignment = {
  id: string;
  round_id: string;
  round_name: string;
  format: string;
  room: string;
  session_label: string;
  order_index: number;
  project_id: string;
  judge_name: string;
  project_title: string;
  project_code: string | null;
  project_category: string;
  project_description: string;
  score_json: string | null;
  comments: string | null;
  submitted_at: number | null;
  rank_choice: number | null;
  attendance_status?: string | null;
  scoring_status?: string | null;
  judge_attendance_status?: string | null;
  student_attendance_status?: string | null;
};

export async function listJudgingRounds(slug: string): Promise<JudgingRound[]> {
  return all<JudgingRound>("SELECT * FROM judging_rounds WHERE chapter_slug = ? ORDER BY created_at DESC", slug);
}

export async function listApprovedJudges(slug: string): Promise<JudgeOption[]> {
  return all<JudgeOption>(
    `SELECT r.id, u.first_name || ' ' || u.last_name AS name,
            json_extract(r.data, '$.institution') AS institution, r.status
     FROM registrations r JOIN users u ON u.id = r.user_id
     WHERE r.chapter_slug = ? AND r.role = 'judge' AND r.status = 'approved'
     ORDER BY u.last_name, u.first_name`,
    slug
  );
}

export async function listApprovedProjects(slug: string): Promise<ProjectOption[]> {
  return all<ProjectOption>(
    `SELECT p.id, p.title, p.project_code AS code, COALESCE(NULLIF(p.focus, ''), NULLIF(p.category_preference, ''), '') AS category,
            p.description
     FROM projects p
     WHERE p.chapter_slug = ? AND EXISTS (
       SELECT 1 FROM registrations r WHERE r.project_id = p.id AND r.role = 'student' AND r.status = 'approved'
     )
     ORDER BY category, p.project_code, p.title`,
    slug
  );
}

export async function listJudgeAssignments(userId: string, slug: string): Promise<JudgeAssignment[]> {
  return all<JudgeAssignment>(
    `SELECT a.id, a.round_id, j.name AS round_name, j.format, a.room, a.session_label, a.order_index,
            u.first_name || ' ' || u.last_name AS judge_name,
            p.id AS project_id, p.title AS project_title, p.project_code, COALESCE(NULLIF(p.focus, ''), NULLIF(p.category_preference, ''), '') AS project_category,
            p.description AS project_description, s.scores AS score_json, s.comments, s.submitted_at, s.rank_choice,
            pa.scoring_status, ec.attendance_status AS judge_attendance_status,
            CASE WHEN EXISTS (SELECT 1 FROM registrations sr2 JOIN event_checkins sec2 ON sec2.registration_id = sr2.id AND sec2.chapter_slug = j.chapter_slug WHERE sr2.project_id = p.id AND sr2.role = 'student' AND sec2.attendance_status = 'absent') THEN 'absent' ELSE NULL END AS student_attendance_status
     FROM judge_assignments a
     JOIN judging_rounds j ON j.id = a.round_id
     JOIN registrations jr ON jr.id = a.judge_registration_id
     JOIN users u ON u.id = jr.user_id
     JOIN projects p ON p.id = a.project_id
     LEFT JOIN judge_scores s ON s.assignment_id = a.id
     LEFT JOIN event_checkins ec ON ec.registration_id = jr.id AND ec.chapter_slug = j.chapter_slug
     LEFT JOIN proctor_assignments pa ON pa.round_id = a.round_id AND pa.room = a.room AND pa.active = 1 AND (pa.category = COALESCE(p.focus_other, p.focus, '') OR (pa.category = '__ALL_POSTER__' AND j.format = 'poster') OR (pa.category = '__ALL_FINAL__' AND j.format = 'final'))
     WHERE j.chapter_slug = ? AND jr.user_id = ? AND j.active = 1
     ORDER BY j.created_at DESC, a.order_index, p.project_code, p.title`,
    slug,
    userId
  );
}

export type JudgeDocument = { id: string; name: string; status: string; original_name: string; content_type: string };

export type JudgeSoaSummary = {
  student_contribution: string | null;
  outside_assistance: string | null;
  ai_disclosure: string | null;
  mentor_involved: number;
  mentor_contribution: string | null;
  safety_ethics: string | null;
  completed_at: string | null;
};

/** Returns only non-identifying SOA content for a judge assigned to the project. */
export async function getJudgeSoaSummary(userId: string, chapterSlug: string, projectId: string): Promise<JudgeSoaSummary | null> {
  return first<JudgeSoaSummary>(
    `SELECT r.soa_student_contribution AS student_contribution,
            r.soa_outside_assistance AS outside_assistance,
            r.soa_ai_disclosure AS ai_disclosure,
            COALESCE(r.soa_mentor_involved, 0) AS mentor_involved,
            r.soa_mentor_contribution AS mentor_contribution,
            r.soa_safety_ethics AS safety_ethics,
            r.soa_completed_at AS completed_at
     FROM registrations r
     WHERE r.chapter_slug = ? AND r.project_id = ? AND r.role = 'student'
       AND EXISTS (
         SELECT 1 FROM judge_assignments ja
         JOIN registrations jr ON jr.id = ja.judge_registration_id
         JOIN judging_rounds j ON j.id = ja.round_id
         WHERE ja.project_id = r.project_id AND jr.user_id = ? AND jr.role = 'judge'
           AND jr.status = 'approved' AND j.active = 1
       )
     LIMIT 1`,
    chapterSlug,
    projectId,
    userId
  );
}

/** Documents visible to a judge only when they are assigned to that project. */
export async function listJudgeProjectDocuments(userId: string, projectId: string): Promise<JudgeDocument[]> {
  return all<JudgeDocument>(
    `SELECT d.id, dr.name, d.status, d.original_name, d.content_type
     FROM documents d JOIN document_requirements dr ON dr.id = d.requirement_id
     WHERE d.status IN ('submitted','under_review','accepted')
       AND EXISTS (SELECT 1 FROM judge_assignments ja JOIN registrations jr ON jr.id = ja.judge_registration_id
                   JOIN judging_rounds j ON j.id = ja.round_id
                   WHERE ja.project_id = ? AND jr.user_id = ? AND jr.role = 'judge' AND jr.status = 'approved' AND j.active = 1)
     ORDER BY dr.sort_order, dr.name, d.created_at DESC`, projectId, userId
  );
}

export async function listRoundAssignments(slug: string, roundId: string): Promise<JudgeAssignment[]> {
  return all<JudgeAssignment>(
    `SELECT a.id, a.round_id, j.name AS round_name, j.format, a.room, a.session_label, a.order_index,
            u.first_name || ' ' || u.last_name AS judge_name,
            p.id AS project_id, p.title AS project_title, p.project_code, COALESCE(NULLIF(p.focus, ''), NULLIF(p.category_preference, ''), '') AS project_category,
            p.description AS project_description, s.scores AS score_json, s.comments, s.submitted_at, s.rank_choice, ec.attendance_status
     FROM judge_assignments a
     JOIN judging_rounds j ON j.id = a.round_id
     JOIN registrations jr ON jr.id = a.judge_registration_id
     JOIN users u ON u.id = jr.user_id
     JOIN projects p ON p.id = a.project_id
     LEFT JOIN judge_scores s ON s.assignment_id = a.id
     LEFT JOIN event_checkins ec ON ec.registration_id = jr.id AND ec.chapter_slug = j.chapter_slug
     WHERE j.chapter_slug = ? AND j.id = ?
     ORDER BY a.order_index, p.project_code, u.last_name, u.first_name`,
    slug,
    roundId
  );
}

export function scoreMap(value: string | null): Record<string, number> {
  return parseJSON<Record<string, number>>(value, {});
}

export type RoundResult = { projectId: string; projectTitle: string; projectCode: string | null; category: string; judgeCount: number; submittedCount: number; robustMean: number | null; median: number | null; rankMedian: number | null; tied: boolean; tieGroup: string | null };

/** Transparent scoring summary: trim one high and one low total when four or more judges score a project. */
export async function listRoundResults(slug: string, roundId: string): Promise<RoundResult[]> {
  const assignments = await listRoundAssignments(slug, roundId);
  const grouped = new Map<string, { title: string; code: string | null; category: string; totals: number[]; ranks: number[]; judgeCount: number }>();
  for (const assignment of assignments) {
    const scores = scoreMap(assignment.score_json);
    const values = JUDGING_CRITERIA.map(([key, , points]) => {
      const rating = scores[key];
      return Number.isFinite(rating) ? (rating / 5) * points : null;
    }).filter((value): value is number => value !== null);
    if (!grouped.has(assignment.project_id)) grouped.set(assignment.project_id, { title: assignment.project_title, code: assignment.project_code, category: assignment.project_category, totals: [], ranks: [], judgeCount: 0 });
    const project = grouped.get(assignment.project_id)!;
    project.judgeCount += 1;
    if (assignment.attendance_status !== "absent" && values.length === JUDGING_CRITERIA.length) project.totals.push(values.reduce((sum, value) => sum + value, 0));
    if (assignment.rank_choice) project.ranks.push(assignment.rank_choice);
  }
  const results: RoundResult[] = Array.from(grouped.entries()).map(([projectId, project]) => {
    const sorted = [...project.totals].sort((a, b) => a - b);
    const trimmed = sorted.length >= 4 ? sorted.slice(1, -1) : sorted;
    const robustMean = trimmed.length ? trimmed.reduce((sum, value) => sum + value, 0) / trimmed.length : null;
    const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
    const ranks = [...project.ranks].sort((a, b) => a - b);
    const rankMedian = ranks.length ? ranks[Math.floor(ranks.length / 2)] : null;
    return { projectId, projectTitle: project.title, projectCode: project.code, category: project.category, judgeCount: project.judgeCount, submittedCount: project.totals.length, robustMean, median, rankMedian, tied: false, tieGroup: null };
  }).sort((a, b) => (b.robustMean ?? -1) - (a.robustMean ?? -1));
  for (let i = 1; i < results.length; i++) {
    const previous = results[i - 1].robustMean;
    const current = results[i].robustMean;
    if (previous !== null && current !== null && Math.abs(previous - current) < 0.01) { results[i - 1].tied = true; results[i].tied = true; }
  }
  for (let i = 0; i < results.length; i++) {
    if (!results[i].tied) continue;
    const currentMean = results[i].robustMean;
    if (currentMean === null) continue;
    const category = results[i].category;
    const group = results.filter((result) => result.tied && result.category === category && result.robustMean !== null && Math.abs(result.robustMean - currentMean) < 0.01).map((result) => result.projectId).sort().join("|");
    results[i].tieGroup = group;
  }
  const groupIds = Array.from(new Set(results.map((result) => result.tieGroup).filter((value): value is string => !!value)));
  for (const group of groupIds) {
    const votes = await all<{ winner_project_id: string; n: number }>("SELECT winner_project_id, COUNT(*) AS n FROM tie_break_votes WHERE round_id = ? AND tie_group = ? GROUP BY winner_project_id ORDER BY n DESC", roundId, group);
    const totalVotes = votes.reduce((sum, vote) => sum + vote.n, 0);
    const leader = votes[0];
    const projectIds = group.split("|").filter(Boolean);
    const eligible = await first<{ n: number }>(`SELECT COUNT(DISTINCT ja.judge_registration_id) AS n FROM judge_assignments ja LEFT JOIN event_checkins ec ON ec.registration_id = ja.judge_registration_id AND ec.chapter_slug = ? WHERE ja.round_id = ? AND ja.project_id IN (${projectIds.map(() => "?").join(",")}) AND COALESCE(ec.attendance_status, 'present') != 'absent'`, slug, roundId, ...projectIds);
    if (leader && (eligible?.n ?? 0) > 0 && totalVotes >= (eligible?.n ?? 0) && leader.n > (eligible?.n ?? 0) / 2) {
      for (const result of results) if (result.tieGroup === group) result.tied = false;
      const winner = results.find((result) => result.projectId === leader.winner_project_id);
      if (winner) winner.robustMean = (winner.robustMean ?? -1) + 0.001;
    }
  }
  results.sort((a, b) => (b.robustMean ?? -1) - (a.robustMean ?? -1) || (a.projectCode ?? a.projectTitle).localeCompare(b.projectCode ?? b.projectTitle));
  return results;
}

export type JudgeTieBreak = { roundId: string; roundName: string; tieGroup: string; projects: { id: string; title: string; code: string | null }[]; vote: string | null };

export async function listJudgeTieBreaks(userId: string, slug: string): Promise<JudgeTieBreak[]> {
  const rounds = await listJudgingRounds(slug);
  const output: JudgeTieBreak[] = [];
  for (const round of rounds) {
    const results = await listRoundResults(slug, round.id);
    const groups = Array.from(new Set(results.map((result) => result.tieGroup).filter((value): value is string => !!value && results.some((result) => result.tied && result.tieGroup === value))));
    for (const tieGroup of groups) {
      const projects = results.filter((result) => result.tieGroup === tieGroup).map((result) => ({ id: result.projectId, title: result.projectTitle, code: result.projectCode }));
      const assigned = await first<{ id: string }>(`SELECT ja.id FROM judge_assignments ja WHERE ja.round_id = ? AND ja.judge_registration_id IN (SELECT id FROM registrations WHERE user_id = ?) AND ja.project_id IN (${projects.map(() => "?").join(",")}) LIMIT 1`, round.id, userId, ...projects.map((project) => project.id));
      if (!assigned) continue;
      const vote = await first<{ winner_project_id: string }>("SELECT winner_project_id FROM tie_break_votes WHERE round_id = ? AND tie_group = ? AND judge_registration_id IN (SELECT id FROM registrations WHERE user_id = ?)", round.id, tieGroup, userId);
      output.push({ roundId: round.id, roundName: round.name, tieGroup, projects, vote: vote?.winner_project_id ?? null });
    }
  }
  return output;
}
