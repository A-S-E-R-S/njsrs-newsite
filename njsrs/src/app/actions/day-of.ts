"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { audit, newId, run, first } from "@/lib/db";
import { type ActionState, str, text } from "@/lib/form";

export async function toggleCheckInAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage check-in." };
  const registrationId = str(fd, "registrationId");
  const existing = await first<{ id: string; checked_out_at: string | null }>("SELECT id, checked_out_at FROM event_checkins WHERE chapter_slug = ? AND registration_id = ?", chapter, registrationId);
  if (existing && !existing.checked_out_at) await run("UPDATE event_checkins SET checked_out_at = CURRENT_TIMESTAMP, note = ? WHERE id = ?", text(fd, "note", 500), existing.id);
  else if (existing) await run("UPDATE event_checkins SET checked_out_at = NULL, note = ? WHERE id = ?", text(fd, "note", 500), existing.id);
  else await run("INSERT INTO event_checkins (id, chapter_slug, registration_id, note) VALUES (?, ?, ?, ?)", newId(), chapter, registrationId, text(fd, "note", 500));
  await audit(ctx.user.id, chapter, existing && !existing.checked_out_at ? "event.check_out" : "event.check_in", registrationId);
  revalidatePath(`/admin/${chapter}/day-of`);
  return { message: existing && !existing.checked_out_at ? "Checked out." : "Checked in." };
}

export async function saveRoomAssignmentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to configure rooms." };
  const roundId = str(fd, "roundId");
  const category = str(fd, "category", 200);
  const room = str(fd, "room", 100);
  if (!roundId || !category || !room) return { error: "Round, category, and room are required." };
  await run("INSERT INTO judging_room_assignments (id, chapter_slug, round_id, category, room, session_label) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(round_id, category) DO UPDATE SET room = excluded.room, session_label = excluded.session_label", newId(), chapter, roundId, category, room, str(fd, "session", 100));
  await audit(ctx.user.id, chapter, "judging.room.save", roundId, `${category} → ${room}`);
  revalidatePath(`/admin/${chapter}/day-of`);
  revalidatePath(`/admin/${chapter}/judging`);
  return { message: "Room assignment saved." };
}

export async function saveStudentIdTemplateAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to configure student IDs." };
  const title = str(fd, "title", 120);
  const subtitle = str(fd, "subtitle", 180);
  const footer = str(fd, "footer", 240);
  const logoUrl = str(fd, "logoUrl", 300) || "/njsrs_logo.png";
  if (!title || !subtitle || !footer) return { error: "ID title, subtitle, and footer are required." };
  await run("UPDATE chapters SET student_id_title = ?, student_id_subtitle = ?, student_id_footer = ?, student_id_logo_url = ?, updated_at = CURRENT_TIMESTAMP WHERE slug = ?", title, subtitle, footer, logoUrl, chapter);
  await audit(ctx.user.id, chapter, "student_id.template.save", null, title);
  revalidatePath(`/admin/${chapter}/day-of`);
  return { message: "Student ID template saved." };
}
