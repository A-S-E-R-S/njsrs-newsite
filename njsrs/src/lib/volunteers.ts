import "server-only";
import { all, first } from "@/lib/db";

export type FairDayVolunteer = { id: string; user_id: string; chapter_slug: string; status: string; first_name: string; last_name: string; email: string };

export async function getVolunteerForUser(userId: string, chapterSlug: string): Promise<FairDayVolunteer | null> {
  return first<FairDayVolunteer>(`SELECT v.id, v.user_id, v.chapter_slug, v.status, u.first_name, u.last_name, u.email FROM fair_day_volunteers v JOIN users u ON u.id = v.user_id WHERE v.user_id = ? AND v.chapter_slug = ? AND v.status = 'active'`, userId, chapterSlug);
}

export async function getUserVolunteerChapters(userId: string): Promise<{ chapter_slug: string; chapter_name: string; chapter_short_name: string }[]> {
  return all(`SELECT v.chapter_slug, c.name AS chapter_name, c.short_name AS chapter_short_name FROM fair_day_volunteers v JOIN chapters c ON c.slug = v.chapter_slug WHERE v.user_id = ? AND v.status = 'active' ORDER BY c.event_date`, userId);
}

export async function listVolunteers(chapterSlug: string): Promise<FairDayVolunteer[]> {
  return all<FairDayVolunteer>(`SELECT v.id, v.user_id, v.chapter_slug, v.status, u.first_name, u.last_name, u.email FROM fair_day_volunteers v JOIN users u ON u.id = v.user_id WHERE v.chapter_slug = ? ORDER BY u.last_name, u.first_name`, chapterSlug);
}
