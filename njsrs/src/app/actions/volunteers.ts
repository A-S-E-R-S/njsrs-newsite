"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { accountInviteEmail, appUrl, sendEmail } from "@/lib/email";
import { findUserByEmail, getCurrentUser, issueResetLink, normalizeEmail } from "@/lib/auth";
import { audit, newId, run, first } from "@/lib/db";
import { getChapter } from "@/lib/chapters";
import { type ActionState, str } from "@/lib/form";

const DENIED: ActionState = { error: "You don't have permission to manage fair-day volunteers." };
function refresh(slug: string) { revalidatePath(`/admin/${slug}/volunteers`); revalidatePath(`/dashboard/${slug}`); }

export async function addVolunteerAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const slug = str(fd, "chapter"); const ctx = await adminForChapter(slug); if (!ctx) return DENIED;
  const email = normalizeEmail(str(fd, "email", 254)); const firstName = str(fd, "firstName", 80); const lastName = str(fd, "lastName", 80);
  if (!email || !firstName || !lastName) return { error: "First name, last name, and email are required." };
  let user = await findUserByEmail(email);
  if (!user) { await run("INSERT INTO users (id, email, first_name, last_name) VALUES (?, ?, ?, ?)", newId(), email, firstName, lastName); user = await findUserByEmail(email); }
  if (!user) return { error: "Could not create the volunteer account." };
  const conflicting = await first<{ role: string }>("SELECT role FROM registrations WHERE user_id = ? AND chapter_slug = ? AND status NOT IN ('withdrawn','rejected') LIMIT 1", user.id, slug);
  if (conflicting) return { error: `This person already has an active ${conflicting.role} role for this event. They must withdraw it before becoming a volunteer.` };
  const proctor = await first<{ id: string }>("SELECT id FROM proctors WHERE user_id = ? AND chapter_slug = ? AND status = 'active'", user.id, slug);
  if (proctor) return { error: "This person already has active proctor access. Remove that access before adding a volunteer role." };
  await run("INSERT INTO fair_day_volunteers (id, chapter_slug, user_id, status) VALUES (?, ?, ?, 'active') ON CONFLICT(chapter_slug, user_id) DO UPDATE SET status = 'active'", newId(), slug, user.id);
  const chapter = await getChapter(slug);
  await sendEmail(accountInviteEmail(user.email, `${ctx.user.firstName} ${ctx.user.lastName}`, `${chapter?.shortName ?? "NJSRS"} fair-day volunteer`, await issueResetLink(user.id, 7 * 24 * 60 * 60 * 1000), chapter?.email ?? undefined));
  await audit(ctx.user.id, slug, "volunteer.add", user.id, email); refresh(slug);
  return { message: `Volunteer added and an account link was sent to ${email}.` };
}

export async function removeVolunteerAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const slug = str(fd, "chapter"); const ctx = await adminForChapter(slug); if (!ctx) return DENIED;
  await run("UPDATE fair_day_volunteers SET status = 'inactive' WHERE id = ? AND chapter_slug = ?", str(fd, "volunteerId"), slug);
  await audit(ctx.user.id, slug, "volunteer.remove", str(fd, "volunteerId")); refresh(slug);
  return { message: "Volunteer access removed." };
}

export async function volunteerCheckInAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser(); const slug = str(fd, "chapter");
  if (!user?.emailVerified) return { error: "Please verify your email first." };
  const volunteer = await first<{ id: string }>("SELECT id FROM fair_day_volunteers WHERE user_id = ? AND chapter_slug = ? AND status = 'active'", user.id, slug);
  if (!volunteer) return { error: "You do not have volunteer access for this event." };
  const registrationId = str(fd, "registrationId");
  const valid = await first<{ id: string }>("SELECT id FROM registrations WHERE id = ? AND chapter_slug = ? AND role IN ('student','judge','sra')", registrationId, slug);
  if (!valid) return { error: "Choose a valid event participant." };
  const existing = await first<{ id: string; checked_out_at: string | null }>("SELECT id, checked_out_at FROM event_checkins WHERE chapter_slug = ? AND registration_id = ?", slug, registrationId);
  if (existing && !existing.checked_out_at) await run("UPDATE event_checkins SET checked_out_at = CURRENT_TIMESTAMP WHERE id = ?", existing.id);
  else if (existing) await run("UPDATE event_checkins SET checked_out_at = NULL WHERE id = ?", existing.id);
  else await run("INSERT INTO event_checkins (id, chapter_slug, registration_id) VALUES (?, ?, ?)", newId(), slug, registrationId);
  await audit(user.id, slug, "volunteer.checkin", registrationId);
  revalidatePath(`/dashboard/${slug}`);
  return { message: existing && !existing.checked_out_at ? "Checked out." : "Checked in." };
}
