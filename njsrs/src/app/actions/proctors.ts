"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { accountInviteEmail, appUrl, sendEmail } from "@/lib/email";
import { findUserByEmail, getCurrentUser, issueResetLink, normalizeEmail } from "@/lib/auth";
import { all, audit, first, newId, run } from "@/lib/db";
import { getChapter } from "@/lib/chapters";
import { getProctorAssignmentForUser, getProctorForUser, listProctorPresenters } from "@/lib/proctors";
import { type ActionState, str, text } from "@/lib/form";

const DENIED: ActionState = { error: "You don't have permission to manage proctors." };
function refresh(slug: string) { revalidatePath(`/admin/${slug}/proctors`); revalidatePath(`/dashboard/${slug}`); }

async function admin(fd: FormData) { const slug = str(fd, "chapter"); const ctx = slug ? await adminForChapter(slug) : null; return ctx ? { ...ctx, slug } : null; }

export async function addProctorAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd); if (!ctx) return DENIED;
  const email = normalizeEmail(str(fd, "email", 254)); const firstName = str(fd, "firstName", 80); const lastName = str(fd, "lastName", 80);
  if (!email || !firstName || !lastName) return { error: "Email, first name, and last name are required." };
  let user = await findUserByEmail(email);
  if (!user) { const id = newId(); await run("INSERT INTO users (id, email, first_name, last_name) VALUES (?, ?, ?, ?)", id, email, firstName, lastName); user = await findUserByEmail(email); }
  if (!user) return { error: "Could not create the proctor account." };
  const conflicting = await first<{ role: string }>("SELECT role FROM registrations WHERE user_id = ? AND chapter_slug = ? AND status NOT IN ('withdrawn','rejected') LIMIT 1", user.id, ctx.slug);
  if (conflicting) return { error: `This person already has an active ${conflicting.role} role for this event. They must withdraw it before being added as a proctor.` };
  await run("INSERT INTO proctors (id, chapter_slug, user_id, status) VALUES (?, ?, ?, 'active') ON CONFLICT(chapter_slug, user_id) DO UPDATE SET status = 'active'", newId(), ctx.slug, user.id);
  const chapter = await getChapter(ctx.slug);
  await sendEmail(accountInviteEmail(user.email, `${ctx.user.firstName} ${ctx.user.lastName}`, `${chapter?.shortName ?? "NJSRS"} proctor`, await issueResetLink(user.id, 7 * 24 * 60 * 60 * 1000), chapter?.email ?? undefined));
  await audit(ctx.user.id, ctx.slug, "proctor.add", user.id, email); refresh(ctx.slug);
  return { message: `Proctor added and an account link was sent to ${email}.` };
}

export async function removeProctorAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd); if (!ctx) return DENIED;
  await run("UPDATE proctors SET status = 'inactive' WHERE id = ? AND chapter_slug = ?", str(fd, "proctorId"), ctx.slug); refresh(ctx.slug); return { message: "Proctor access removed." };
}

export async function assignProctorAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd); if (!ctx) return DENIED;
  const proctorId = str(fd, "proctorId"); const roundId = str(fd, "roundId"); const category = str(fd, "category", 200); const room = str(fd, "room", 100);
  if (!proctorId || !roundId || !category || !room) return { error: "Choose a proctor, round, category, and room." };
  const expected = Math.max(1, Math.min(120, Number(str(fd, "expectedMinutes")) || 18));
  const valid = await first<{ id: string }>("SELECT pa.id FROM proctors p JOIN judging_rounds r ON r.chapter_slug = p.chapter_slug WHERE p.id = ? AND p.chapter_slug = ? AND r.id = ? AND p.status = 'active'", proctorId, ctx.slug, roundId);
  if (!valid) return { error: "Choose a valid active proctor and judging round." };
  const occupied = await first<{ id: string }>("SELECT id FROM proctor_assignments WHERE chapter_slug = ? AND round_id = ? AND category = ? AND proctor_id != ? AND active = 1", ctx.slug, roundId, category, proctorId);
  if (occupied) return { error: "That category already has a proctor for this round." };
  await run(`INSERT INTO proctor_assignments (id, chapter_slug, proctor_id, round_id, category, room, expected_minutes) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(proctor_id, round_id, category) DO UPDATE SET room = excluded.room, expected_minutes = excluded.expected_minutes, active = 1`, newId(), ctx.slug, proctorId, roundId, category, room, expected);
  await audit(ctx.user.id, ctx.slug, "proctor.assign", proctorId, `${category} · ${room}`); refresh(ctx.slug); return { message: "Proctor assignment saved." };
}

async function authorized(userId: string, slug: string) { const p = await getProctorForUser(userId, slug); const a = p ? await getProctorAssignmentForUser(userId, slug) : null; return p && a ? { p, a } : null; }

export async function setProctorPhaseAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser(); const slug = str(fd, "chapter"); if (!user || !user.emailVerified) return { error: "Please verify your email first." };
  const auth = await authorized(user.id, slug); if (!auth) return { error: "You are not assigned as a proctor for this event." };
  const phase = str(fd, "phase"); if (!["presentation", "judge_qa", "audience_qa", "stopped"].includes(phase)) return { error: "Invalid timer phase." };
  const presenters = await listProctorPresenters(auth.a.id); const current = presenters[Number(fd.get("index") ?? 0)] ?? presenters[0];
  if (!current && phase !== "stopped") return { error: "There are no presenters assigned to this room yet." };
  const session = await first<{ id: string }>("SELECT id FROM proctor_sessions WHERE assignment_id = ?", auth.a.id);
  const sessionId = session?.id ?? newId();
  if (!session) await run("INSERT INTO proctor_sessions (id, assignment_id, current_project_id, current_index, phase, started_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)", sessionId, auth.a.id, current?.project_id ?? null, Number(fd.get("index") ?? 0), phase);
  else await run("UPDATE proctor_sessions SET current_project_id = ?, current_index = ?, phase = ?, started_at = CASE WHEN ? = 'stopped' THEN started_at ELSE CURRENT_TIMESTAMP END, stopped_at = CASE WHEN ? = 'stopped' THEN CURRENT_TIMESTAMP ELSE NULL END, updated_at = CURRENT_TIMESTAMP WHERE id = ?", current?.project_id ?? null, Number(fd.get("index") ?? 0), phase, phase, phase, sessionId);
  if (current && phase !== "stopped") await run("INSERT INTO proctor_presenter_progress (id, session_id, project_id, status, started_at) VALUES (?, ?, ?, 'presenting', CURRENT_TIMESTAMP) ON CONFLICT(session_id, project_id) DO UPDATE SET status = 'presenting', started_at = COALESCE(started_at, CURRENT_TIMESTAMP)", newId(), sessionId, current.project_id);
  revalidatePath(`/dashboard/${slug}`); return { message: phase === "stopped" ? "Timer stopped." : `${phase === "presentation" ? "Presentation" : phase === "judge_qa" ? "Judge Q&A" : "Audience Q&A"} timer started.` };
}

export async function nextProctorPresenterAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser(); const slug = str(fd, "chapter"); if (!user) return { error: "Please sign in." }; const auth = await authorized(user.id, slug); if (!auth) return { error: "You are not assigned as a proctor." };
  const presenters = await listProctorPresenters(auth.a.id); const index = Number(fd.get("index") ?? 0); const current = presenters[index]; const next = presenters[index + 1];
  const session = await first<{ id: string; started_at: string | null }>("SELECT id, started_at FROM proctor_sessions WHERE assignment_id = ?", auth.a.id); if (!session) return { error: "Start the first presenter timer before advancing." };
  if (session.started_at) {
    const elapsedMinutes = (Date.now() - new Date(session.started_at.replace(" ", "T") + "Z").getTime()) / 60000;
    if (elapsedMinutes > auth.a.expected_minutes + 2) {
      const message = `${auth.a.category} in ${auth.a.room} is running approximately ${Math.round(elapsedMinutes - auth.a.expected_minutes)} minutes behind schedule.`;
      await run("INSERT INTO proctor_alerts (id, chapter_slug, assignment_id, message) VALUES (?, ?, ?, ?)", newId(), slug, auth.a.id, message);
      const admins = await all<{ email: string }>("SELECT u.email FROM chapter_admins ca JOIN users u ON u.id = ca.user_id WHERE ca.chapter_slug = ?", slug);
      for (const admin of admins) await sendEmail({ to: admin.email, subject: `NJSRS schedule alert · ${auth.a.room}`, text: `${message}\n\nOpen the admin panel: ${await appUrl()}/admin/${slug}/day-of` });
    }
  }
  if (current) await run("UPDATE proctor_presenter_progress SET status = 'complete', completed_at = CURRENT_TIMESTAMP WHERE session_id = ? AND project_id = ?", session.id, current.project_id);
  if (next) {
    await run("UPDATE proctor_sessions SET current_project_id = ?, current_index = ?, phase = 'presentation', started_at = CURRENT_TIMESTAMP, stopped_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?", next.project_id, index + 1, session.id);
    await run("INSERT INTO proctor_presenter_progress (id, session_id, project_id, status, started_at) VALUES (?, ?, ?, 'presenting', CURRENT_TIMESTAMP) ON CONFLICT(session_id, project_id) DO UPDATE SET status = 'presenting', started_at = CURRENT_TIMESTAMP", newId(), session.id, next.project_id);
  } else await run("UPDATE proctor_sessions SET phase = 'stopped', stopped_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?", session.id);
  revalidatePath(`/dashboard/${slug}`); return { message: next ? "Next presenter is ready." : "All presenters are complete." };
}

export async function proctorAttendanceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser(); const slug = str(fd, "chapter"); if (!user) return { error: "Please sign in." }; const auth = await authorized(user.id, slug); if (!auth) return { error: "You are not assigned as a proctor." };
  const registrationId = str(fd, "registrationId"); const valid = await first<{ id: string }>(`SELECT r.id FROM registrations r LEFT JOIN projects p ON p.id = r.project_id JOIN judging_rounds rr ON rr.id = ? WHERE r.id = ? AND r.chapter_slug = ? AND ((r.role = 'judge' AND EXISTS (SELECT 1 FROM judge_assignments ja WHERE ja.round_id = ? AND ja.judge_registration_id = r.id AND ja.room = ?)) OR (r.role = 'student' AND (COALESCE(p.focus_other, p.focus, '') = ? OR (rr.format = 'poster' AND ? = '__ALL_POSTER__') OR (rr.format = 'final' AND ? = '__ALL_FINAL__'))))`, auth.a.round_id, registrationId, slug, auth.a.round_id, auth.a.room, auth.a.category, auth.a.category, auth.a.category); if (!valid) return { error: "That participant is not in your room." };
  const status = str(fd, "attendance") === "absent" ? "absent" : "present";
  const existing = await first<{ id: string }>("SELECT id FROM event_checkins WHERE registration_id = ? AND chapter_slug = ?", registrationId, slug);
  if (existing) await run("UPDATE event_checkins SET checked_out_at = NULL, checked_in_at = CURRENT_TIMESTAMP, attendance_status = ?, note = ? WHERE id = ?", status, text(fd, "note", 300), existing.id); else await run("INSERT INTO event_checkins (id, chapter_slug, registration_id, note, attendance_status) VALUES (?, ?, ?, ?, ?)", newId(), slug, registrationId, text(fd, "note", 300), status);
  revalidatePath(`/dashboard/${slug}`); return { message: "Attendance updated." };
}
