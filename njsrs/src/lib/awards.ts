import "server-only";
import { all } from "@/lib/db";

export type SpecialAward = {
  id: string; chapter_slug: string; name: string; donor: string; description: string;
  active: number; sort_order: number;
};

export type SpecialAwardJudge = { award_id: string; judge_registration_id: string; name: string; institution: string };
export type AwardWinner = { id: string; award_type: string; award_id: string | null; round_id: string | null; project_id: string; title: string; notes: string; project_title: string; project_code: string | null };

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
  return all<AwardWinner>(`SELECT aw.id, aw.award_type, aw.award_id, aw.round_id, aw.project_id, aw.title, aw.notes, p.title AS project_title, p.project_code
    FROM award_winners aw JOIN projects p ON p.id = aw.project_id WHERE aw.chapter_slug = ? ORDER BY aw.award_type, aw.title, p.project_code, p.title`, slug);
}
