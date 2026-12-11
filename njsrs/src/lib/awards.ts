import "server-only";
import { all, first, newId, run } from "@/lib/db";
import { listRoundResults } from "@/lib/judging";

export type SpecialAward = {
  id: string; chapter_slug: string; name: string; donor: string; description: string;
  active: number; sort_order: number;
};

export type SpecialAwardJudge = { award_id: string; judge_registration_id: string; name: string; institution: string };
export type AwardWinner = { id: string; award_type: string; award_id: string | null; round_id: string | null; project_id: string; title: string; notes: string; project_title: string; project_code: string | null; source?: string; placement?: number };

export async function listSpecialAwards(slug: string): Promise<SpecialAward[]> {
  return all<SpecialAward>("SELECT * FROM special_awards WHERE chapter_slug = ? ORDER BY sort_order, name", slug);
}

export async function listSpecialAwardJudges(slug: string): Promise<SpecialAwardJudge[]> {
  return all<SpecialAwardJudge>(
    `SELECT saj.award_id, saj.judge_registration_id, u.first_name || ' ' || u.last_name AS name,
            COALESCE(json_extract(r.data, '$.institution'), '') AS institution
     FROM special_award_judges saj
     JOIN special_awards sa ON sa.id = saj.award_id
     JOIN registrations r ON r.id = saj.judge_registration_id
     JOIN users u ON u.id = r.user_id
     WHERE sa.chapter_slug = ? ORDER BY u.last_name, u.first_name`, slug
  );
}

export async function listSpecialAwardsForJudge(userId: string, slug: string): Promise<SpecialAward[]> {
  return all<SpecialAward>(
    `SELECT sa.* FROM special_awards sa JOIN special_award_judges saj ON saj.award_id = sa.id
     JOIN registrations r ON r.id = saj.judge_registration_id
     WHERE sa.chapter_slug = ? AND r.user_id = ? AND sa.active = 1 ORDER BY sa.sort_order, sa.name`, slug, userId
  );
}

export async function listAwardWinners(slug: string): Promise<AwardWinner[]> {
  return all<AwardWinner>(`SELECT aw.id, aw.award_type, aw.award_id, aw.round_id, aw.project_id, aw.title, aw.notes, aw.source, aw.placement, p.title AS project_title, p.project_code
    FROM award_winners aw JOIN projects p ON p.id = aw.project_id WHERE aw.chapter_slug = ? ORDER BY aw.award_type, aw.title, p.project_code, p.title`, slug);
}

/** Creates automatic category/poster/final suggestions once every room in a round closes scoring. Manual edits are preserved. */
export async function populateAutomaticWinnersForRound(chapterSlug: string, roundId: string): Promise<number> {
  const round = await first<{ format: "oral" | "poster" | "final"; name: string }>("SELECT format, name FROM judging_rounds WHERE id = ? AND chapter_slug = ?", roundId, chapterSlug);
  if (!round) return 0;
  if (round.format === "oral") await run("UPDATE registrations SET fair_selected = 0, updated_at = CURRENT_TIMESTAMP WHERE chapter_slug = ? AND role = 'student' AND project_id IN (SELECT project_id FROM judge_assignments WHERE round_id = ?)", chapterSlug, roundId);
  const results = await listRoundResults(chapterSlug, roundId);
  const groups = new Map<string, typeof results>();
  for (const result of results) {
    if (result.robustMean === null || result.tied) continue;
    const group = round.format === "oral" ? result.category : "__overall__";
    const list = groups.get(group) ?? [];
    list.push(result);
    groups.set(group, list);
  }
  let created = 0;
  for (const [group, projects] of groups) {
    const ranked = projects.sort((a, b) => (b.robustMean ?? -1) - (a.robustMean ?? -1) || (a.rankMedian ?? 999) - (b.rankMedian ?? 999) || (a.projectCode ?? a.projectTitle).localeCompare(b.projectCode ?? b.projectTitle));
    if (!ranked.length) continue;
    const awardType = round.format;
    for (let index = 0; index < Math.min(3, ranked.length); index++) {
      const winner = ranked[index];
      const placement = index + 1;
      const title = round.format === "oral" ? `${group} oral — ${placement}${placement === 1 ? "st" : placement === 2 ? "nd" : "rd"} place` : `${round.format === "poster" ? "Poster session" : "Final round"} — ${placement}${placement === 1 ? "st" : placement === 2 ? "nd" : "rd"} place`;
      const existing = await first<{ id: string; source: string }>("SELECT id, source FROM award_winners WHERE chapter_slug = ? AND award_type = ? AND round_id = ? AND placement = ? LIMIT 1", chapterSlug, awardType, roundId, placement);
      if (existing?.source === "manual") continue;
      const notes = `Automatically populated from ${round.name}; review if a correction is needed.`;
      if (existing) await run("UPDATE award_winners SET project_id = ?, title = ?, notes = ?, source = 'automatic', selected_by = NULL WHERE id = ?", winner.projectId, title, notes, existing.id);
      else await run("INSERT INTO award_winners (id, chapter_slug, award_type, round_id, placement, project_id, title, notes, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'automatic')", newId(), chapterSlug, awardType, roundId, placement, winner.projectId, title, notes);
      if (round.format === "oral" && placement === 1) await run("UPDATE registrations SET fair_selected = 1, updated_at = CURRENT_TIMESTAMP WHERE project_id = ? AND chapter_slug = ? AND role = 'student'", winner.projectId, chapterSlug);
      created++;
    }
  }
  return created;
}

export async function finalizeAutomaticWinnersIfReady(chapterSlug: string, roundId: string): Promise<{ ready: boolean; count: number }> {
  const remaining = await first<{ n: number }>("SELECT COUNT(*) AS n FROM proctor_assignments WHERE round_id = ? AND active = 1 AND scoring_status != 'closed'", roundId);
  if ((remaining?.n ?? 0) > 0) return { ready: false, count: 0 };
  const results = await listRoundResults(chapterSlug, roundId);
  if (results.some((result) => result.tied)) return { ready: false, count: 0 };
  return { ready: true, count: await populateAutomaticWinnersForRound(chapterSlug, roundId) };
}
