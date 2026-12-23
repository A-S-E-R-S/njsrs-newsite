"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { all, audit, batch, env, first, newId, run, stmt } from "@/lib/db";
import { accountInviteEmail, appUrl, fairSelectionEmail, missingDocumentEmail, projectRemovedEmail, resetEmail, schoolPaymentReminderEmail, sendEmail, statusEmail } from "@/lib/email";
import { destroyAllSessions, findUserByEmail, issueResetLink, normalizeEmail, type User } from "@/lib/auth";
import { adminForChapter, nationalAdmin } from "@/lib/admin";
import { getChapter } from "@/lib/chapters";
import type { JudgeData } from "@/lib/registrations";
import { type ActionState, bool, isEmail, isISODate, str, text } from "@/lib/form";
import { ROLE_LABELS, isStatus, type Role } from "@/lib/options";
import { EVENT_DATES } from "@/lib/event";
import { deleteDocumentRecords, purgeDocumentObjects } from "@/lib/documents";
import { purgeSignatureObjects } from "@/lib/signatures";

const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
const DENIED: ActionState = { error: "You don't have permission to manage this chapter." };

function refreshChapter(slug: string) {
  revalidatePath(`/admin/${slug}`, "layout");
  revalidatePath(`/chapters/${slug}`);
}

async function chapterAdmin(fd: FormData): Promise<{ user: User; slug: string } | null> {
  const slug = str(fd, "chapter");
  const ctx = slug ? await adminForChapter(slug) : null;
  return ctx ? { user: ctx.user, slug } : null;
}

type RegTarget = {
  id: string;
  user_id: string;
  role: Role;
  status: string;
  project_id: string | null;
  school_id: string | null;
  email: string;
  first_name: string;
};

async function loadReg(slug: string, id: string): Promise<RegTarget | null> {
  return first<RegTarget>(
    `SELECT r.id, r.user_id, r.role, r.status, r.project_id, r.school_id, u.email, u.first_name
     FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.id = ? AND r.chapter_slug = ?`,
    id,
    slug
  );
}

/**
 * Creates an invited (passwordless) user, or returns the existing one. With
 * `requireVerified`, an existing account must have proven it owns the email,
 * so admin access can't land on an account someone else squatted.
 */
async function findOrInviteUser(
  email: string,
  firstName: string,
  lastName: string,
  requireVerified = false
): Promise<{ id: string; created: boolean } | { error: string }> {
  const existing = await findUserByEmail(email);
  if (existing) {
    if (requireVerified && (!existing.email_verified_at || !existing.password_hash)) {
      return {
        error: `${email} has an account that hasn't been verified yet. Ask them to log in and verify their email (or use "Email password link" on their user page), then try again.`,
      };
    }
    if (existing.disabled) return { error: `${email}'s account is disabled.` };
    return { id: existing.id, created: false };
  }
  if (!firstName || !lastName) return { error: "First and last name are required for a new account." };
  const id = newId();
  await run(
    "INSERT INTO users (id, email, first_name, last_name) VALUES (?, ?, ?, ?)",
    id,
    email,
    firstName,
    lastName
  );
  return { id, created: true };
}

// ================================================================ registrations

export async function setRegistrationStatusAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const status = str(fd, "status");
  if (!isStatus(status)) return { error: "Invalid status." };
  const reg = await loadReg(ctx.slug, str(fd, "id"));
  if (!reg) return { error: "Registration not found." };
  await purgeDocumentObjects({ registrationId: reg.id });
  if (status === "withdrawn" || status === "rejected") await deleteDocumentRecords(reg.id);
  if (reg.status === status) return {};

  await run(
    `UPDATE registrations SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
     updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    status,
    ctx.user.id,
    reg.id
  );
  await audit(ctx.user.id, ctx.slug, `${reg.role}.${status}`, reg.id, `${reg.first_name} (${reg.email})`);

  // Quick-action buttons omit the checkbox and always notify.
  const notify = fd.has("notifyField") ? bool(fd, "notify") : true;
  if (notify && (status === "approved" || status === "rejected")) {
    const chapter = await getChapter(ctx.slug);
    await sendEmail(
      statusEmail(
        reg.email,
        reg.first_name,
        ROLE_LABELS[reg.role],
        chapter?.shortName ?? "NJSRS",
        status,
        `${await appUrl()}/dashboard/${ctx.slug}`,
        chapter?.email ?? undefined
      )
    );
  }
  refreshChapter(ctx.slug);
  return { message: `Marked ${status}.` };
}

/** Creates isolated, unpublished sandbox records for admin rehearsal. */
export async function createTestDataAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const source = await getChapter(ctx.slug);
  if (!source) return { error: "Event not found." };
  const testSlug = `${ctx.slug}-sandbox`;
  if (await first<{ slug: string }>("SELECT slug FROM chapters WHERE slug = ?", testSlug)) {
    return { message: "The isolated test sandbox already exists. Use it from the admin panel or clear it first." };
  }
  const schoolId = newId();
  const sraId = newId();
  const judgeId = newId();
  const proctorId = newId();
  const studentId = newId();
  const sraRegId = newId();
  const judgeRegId = newId();
  const studentRegId = newId();
  const projectId = newId();
  const oralRoundId = newId();
  const posterRoundId = newId();
  const finalRoundId = newId();
  const proctorRecordId = newId();
  const proctorAssignmentId = newId();
  const proctorSessionId = newId();
  const presenterProgressId = newId();
  const judgeAssignmentId = newId();
  const judgeScoreId = newId();
  const specialAwardId = newId();
  const awardSpecialId = newId();
  const awardOralId = newId();
  const awardPosterId = newId();
  const awardFinalId = newId();
  const methods = JSON.stringify(["Survey study"]);
  await batch([
    stmt(`INSERT INTO chapters (slug, name, short_name, full_name, description, about, announcement, event_details, student_fee, contact_email, venue, event_date, registration_deadline, registration_open_date, payment_deadline, internal_review_deadline, finalist_selection_date, event_schedule, special_awards, categories, judge_availability, published, sort_order, subdomain)
      VALUES (?, ?, ?, ?, ?, '', 'SANDBOX — no live registrations or emails', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 999, NULL)`,
      testSlug, `${source.name} Test Sandbox`, "TEST", `${source.fullName} Test Sandbox`, "Isolated admin rehearsal data", source.studentFee, source.email, source.venue, source.eventDate, source.registrationDeadline, source.registrationOpenDate, source.paymentDeadline, source.internalReviewDeadline, source.finalistSelectionDate, source.eventSchedule, source.specialAwards, JSON.stringify(source.categories), JSON.stringify(source.judgeAvailability)),
    stmt("INSERT INTO schools (id, chapter_slug, name, town) VALUES (?, ?, ?, ?)", schoolId, testSlug, "NJSRS Test School", "Sandbox"),
    stmt("INSERT INTO users (id, email, first_name, last_name, email_verified_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)", sraId, `njsrs-test-sra@invalid`, "Test", "SRA"),
    stmt("INSERT INTO users (id, email, first_name, last_name, email_verified_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)", judgeId, `njsrs-test-judge@invalid`, "Test", "Judge"),
    stmt("INSERT INTO users (id, email, first_name, last_name, email_verified_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)", studentId, `njsrs-test-student@invalid`, "Test", "Student"),
    stmt("INSERT INTO users (id, email, first_name, last_name, email_verified_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)", proctorId, `njsrs-test-proctor@invalid`, "Test", "Proctor"),
    stmt("INSERT INTO projects (id, chapter_slug, title, description, domains, methods, focus, focus_other, project_code) VALUES (?, ?, ?, ?, '[]', ?, ?, '', ?)", projectId, testSlug, "Test project — conditional documents", "Sandbox project for rehearsing review and judging workflows.", methods, source.categories[0] ?? "Other", "TEST-01"),
    stmt("INSERT INTO registrations (id, user_id, chapter_slug, role, status, school_id, data) VALUES (?, ?, ?, 'sra', 'approved', ?, ?)", sraRegId, sraId, testSlug, schoolId, JSON.stringify({ title: "Test SRA" })),
    stmt("INSERT INTO registrations (id, user_id, chapter_slug, role, status, school_id, data) VALUES (?, ?, ?, 'judge', 'approved', ?, ?)", judgeRegId, judgeId, testSlug, schoolId, JSON.stringify({ institution: "NJSRS Test Institution", expertise: "General science" })),
    stmt("INSERT INTO registrations (id, user_id, chapter_slug, role, status, school_id, project_id, data, fair_selected, soa_student_signature, soa_parent_name, soa_parent_signature, soa_teacher_name, soa_teacher_signature, soa_student_contribution, soa_outside_assistance, soa_ai_disclosure, soa_completed_at, photo_release_opt_out) VALUES (?, ?, ?, 'student', 'approved', ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, 1)", studentRegId, studentId, testSlug, schoolId, projectId, JSON.stringify({ grade: "11", shirtSize: "M" }), "Test Student", "Test Parent", "Test Parent", "Test Teacher", "Test Teacher", "Test contribution", "N/A", "N/A"),
    stmt("INSERT INTO proctors (id, chapter_slug, user_id, status) VALUES (?, ?, ?, 'active')", proctorRecordId, testSlug, proctorId),
    stmt("INSERT INTO judging_rounds (id, chapter_slug, name, format) VALUES (?, ?, 'Test category judging', 'oral'), (?, ?, 'Test poster session', 'poster'), (?, ?, 'Test final round', 'final')", oralRoundId, testSlug, posterRoundId, testSlug, finalRoundId, testSlug),
    stmt("INSERT INTO proctor_assignments (id, chapter_slug, proctor_id, round_id, category, room, expected_minutes, scoring_status) VALUES (?, ?, ?, ?, ?, 'Test Room 1', 18, 'open')", proctorAssignmentId, testSlug, proctorRecordId, oralRoundId, source.categories[0] ?? "Other"),
    stmt("INSERT INTO proctor_sessions (id, assignment_id, current_project_id, current_index, phase, started_at) VALUES (?, ?, ?, 0, 'presentation', CURRENT_TIMESTAMP)", proctorSessionId, proctorAssignmentId, projectId),
    stmt("INSERT INTO proctor_presenter_progress (id, session_id, project_id, status, started_at) VALUES (?, ?, ?, 'presenting', CURRENT_TIMESTAMP)", presenterProgressId, proctorSessionId, projectId),
    stmt("INSERT INTO judge_assignments (id, round_id, judge_registration_id, project_id, room, session_label, order_index) VALUES (?, ?, ?, ?, 'Test Room 1', 'Test session', 1)", judgeAssignmentId, oralRoundId, judgeRegId, projectId),
    stmt("INSERT INTO judge_scores (id, assignment_id, scores, comments, rank_choice) VALUES (?, ?, ?, 'Sandbox score for testing results and awards.', 1)", judgeScoreId, judgeAssignmentId, JSON.stringify({ problem: 5, scientificThought: 4, creativity: 5, acknowledgements: 5, researchDesign: 4, methods: 4, results: 5, discussion: 4, references: 5, communication: 5 })),
    stmt("INSERT INTO special_awards (id, chapter_slug, name, donor, description, active, sort_order) VALUES (?, ?, 'Sandbox special award', 'Test donor', 'Synthetic award for rehearsal.', 1, 1)", specialAwardId, testSlug),
    stmt("INSERT INTO special_award_judges (award_id, judge_registration_id) VALUES (?, ?)", specialAwardId, judgeRegId),
    stmt("INSERT INTO award_winners (id, chapter_slug, award_type, award_id, round_id, project_id, title, source, placement) VALUES (?, ?, 'special', ?, NULL, ?, 'Sandbox special award', 'manual', 1), (?, ?, 'oral', NULL, ?, ?, 'Category 1st place', 'automatic', 1), (?, ?, 'poster', NULL, ?, ?, 'Poster 1st place', 'automatic', 1), (?, ?, 'final', NULL, ?, ?, 'Final 1st place', 'automatic', 1)", awardSpecialId, testSlug, specialAwardId, projectId, awardOralId, testSlug, oralRoundId, projectId, awardPosterId, testSlug, posterRoundId, projectId, awardFinalId, testSlug, finalRoundId, projectId),
  ]);
  const sourceRequirements = await all<{ id: string; role: string; name: string; description: string; kind: string; required: number; deadline: string | null; allowed_extensions: string; max_bytes: number; active: number; sort_order: number; stage: string; input_type: string; max_files: number; total_max_bytes: number; condition_key: string }>(
    "SELECT id, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, active, sort_order, stage, input_type, max_files, total_max_bytes, condition_key FROM document_requirements WHERE chapter_slug = ? AND active = 1",
    ctx.slug
  ).catch(() => []);
  const requirementIds = new Map<string, string>();
  for (const requirement of sourceRequirements) {
    const id = `${testSlug}-${requirement.id}`.slice(0, 180);
    requirementIds.set(requirement.id, id);
    await run("INSERT INTO document_requirements (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, active, sort_order, stage, input_type, max_files, total_max_bytes, condition_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", id, testSlug, requirement.role, requirement.name, requirement.description, requirement.kind, requirement.required, requirement.deadline, requirement.allowed_extensions, requirement.max_bytes, 1, requirement.sort_order, requirement.stage, requirement.input_type, requirement.max_files, requirement.total_max_bytes, requirement.condition_key);
  }
  const testFiles = sourceRequirements.filter((item) => item.role === "student" && item.stage === "registration" && item.input_type === "file").slice(0, 3);
  for (const [index, requirement] of testFiles.entries()) {
    const requirementId = requirementIds.get(requirement.id);
    if (!requirementId) continue;
    const documentId = newId();
    const key = `documents/${testSlug}/${studentId}/${documentId}/sandbox-${index + 1}.pdf`;
    await env().UPLOADS.put(key, new TextEncoder().encode("%PDF-1.4\n% NJSRS sandbox test file\n"), { httpMetadata: { contentType: "application/pdf" } });
    await run("INSERT INTO documents (id, requirement_id, chapter_slug, user_id, registration_id, r2_key, original_name, content_type, size_bytes, status, review_notes) VALUES (?, ?, ?, ?, ?, ?, ?, 'application/pdf', ?, ?, ?)", documentId, requirementId, testSlug, studentId, studentRegId, key, `sandbox-${index + 1}.pdf`, 37, index === 1 ? "needs_revision" : index === 2 ? "accepted" : "submitted", index === 1 ? "Sandbox feedback: test resubmission workflow." : "");
  }
  const finalistLink = sourceRequirements.find((item) => item.role === "student" && item.stage === "finalist" && item.input_type === "link");
  if (finalistLink) {
    const requirementId = requirementIds.get(finalistLink.id);
    if (requirementId) await run("INSERT INTO documents (id, requirement_id, chapter_slug, user_id, registration_id, r2_key, original_name, content_type, size_bytes, source_url, status) VALUES (?, ?, ?, ?, ?, ?, 'Sandbox Google Slides link', 'text/uri-list', 0, ?, 'accepted')", newId(), requirementId, testSlug, studentId, studentRegId, `links/${testSlug}/${studentId}/sandbox-final-slides`, "https://docs.google.com/presentation/d/sandbox-test");
  }
  await audit(ctx.user.id, ctx.slug, "admin.test_sandbox.created", testSlug, "Created isolated SRA, judge, student, school, and project fixtures");
  revalidatePath(`/admin/${ctx.slug}`);
  return { message: `Test sandbox created at /admin/${testSlug}. No live event data or email recipients were used.` };
}

export async function clearTestDataAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const testSlug = `${ctx.slug}-sandbox`;
  const users = await all<{ id: string }>("SELECT id FROM users WHERE email LIKE 'njsrs-test-%@invalid'");
  const objects = await all<{ r2_key: string }>("SELECT r2_key FROM documents WHERE chapter_slug = ? AND r2_key != ''", testSlug).catch(() => []);
  for (const object of objects) await env().UPLOADS.delete(object.r2_key).catch(() => undefined);
  await run("DELETE FROM chapters WHERE slug = ?", testSlug);
  for (const user of users) await run("DELETE FROM users WHERE id = ?", user.id);
  await audit(ctx.user.id, ctx.slug, "admin.test_sandbox.cleared", testSlug);
  revalidatePath(`/admin/${ctx.slug}`);
  return { message: "The isolated test sandbox was removed. Live event data was not changed." };
}

async function clearOperationalRows(chapter: string): Promise<void> {
  await run("DELETE FROM award_winners WHERE chapter_slug = ?", chapter);
  await run("DELETE FROM tie_break_votes WHERE round_id IN (SELECT id FROM judging_rounds WHERE chapter_slug = ?)", chapter);
  await run("DELETE FROM judge_scores WHERE assignment_id IN (SELECT ja.id FROM judge_assignments ja JOIN judging_rounds jr ON jr.id = ja.round_id WHERE jr.chapter_slug = ?)", chapter);
  await run("DELETE FROM judge_assignments WHERE round_id IN (SELECT id FROM judging_rounds WHERE chapter_slug = ?)", chapter);
  await run("DELETE FROM judging_room_assignments WHERE chapter_slug = ?", chapter);
  await run("DELETE FROM proctor_presenter_progress WHERE session_id IN (SELECT ps.id FROM proctor_sessions ps JOIN proctor_assignments pa ON pa.id = ps.assignment_id WHERE pa.chapter_slug = ?)", chapter);
  await run("DELETE FROM proctor_sessions WHERE assignment_id IN (SELECT id FROM proctor_assignments WHERE chapter_slug = ?)", chapter);
  await run("DELETE FROM proctor_alerts WHERE chapter_slug = ?", chapter);
  await run("DELETE FROM proctor_assignments WHERE chapter_slug = ?", chapter);
  await run("DELETE FROM proctors WHERE chapter_slug = ?", chapter);
  await run("DELETE FROM fair_day_volunteers WHERE chapter_slug = ?", chapter).catch(() => undefined);
  await run("DELETE FROM judging_rounds WHERE chapter_slug = ?", chapter);
  await run("DELETE FROM master_presentations WHERE chapter_slug = ?", chapter);
  await run("DELETE FROM sponsor_inquiries WHERE chapter_slug = ?", chapter);
}

export async function clearRegistrationsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  if (str(fd, "confirmation") !== "CLEAR REGISTRATIONS") return { error: "Type CLEAR REGISTRATIONS exactly to confirm." };
  const docs = await all<{ r2_key: string }>("SELECT r2_key FROM documents WHERE chapter_slug = ? AND r2_key != ''", ctx.slug).catch(() => []);
  for (const doc of docs) await env().UPLOADS.delete(doc.r2_key).catch(() => undefined);
  const signedRegistrations = await all<{ id: string }>("SELECT id FROM registrations WHERE chapter_slug = ?", ctx.slug).catch(() => []);
  for (const registration of signedRegistrations) await purgeSignatureObjects(registration.id);
  await clearOperationalRows(ctx.slug);
  await run("DELETE FROM signature_requests WHERE chapter_slug = ?", ctx.slug);
  await run("DELETE FROM signature_artifacts WHERE chapter_slug = ?", ctx.slug);
  await run("DELETE FROM documents WHERE chapter_slug = ?", ctx.slug);
  await run("DELETE FROM registrations WHERE chapter_slug = ?", ctx.slug);
  await run("DELETE FROM projects WHERE chapter_slug = ?", ctx.slug);
  await run("DELETE FROM schools WHERE chapter_slug = ?", ctx.slug);
  await audit(ctx.user.id, ctx.slug, "admin.registrations.cleared", null, "Registrations, projects, schools, documents, and event operations cleared");
  refreshChapter(ctx.slug);
  return { message: "All registrations, projects, schools, uploaded files, and event operations were cleared. User accounts were preserved." };
}

export async function clearEventDataAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  if (str(fd, "confirmation") !== "CLEAR EVENT DATA") return { error: "Type CLEAR EVENT DATA exactly to confirm." };
  const docs = await all<{ r2_key: string }>("SELECT r2_key FROM documents WHERE chapter_slug = ? AND r2_key != ''", ctx.slug).catch(() => []);
  for (const doc of docs) await env().UPLOADS.delete(doc.r2_key).catch(() => undefined);
  await clearOperationalRows(ctx.slug);
  await run("DELETE FROM signature_requests WHERE chapter_slug = ?", ctx.slug);
  await run("DELETE FROM documents WHERE chapter_slug = ?", ctx.slug);
  await audit(ctx.user.id, ctx.slug, "admin.event_data.cleared", null, "Judging, awards, inquiries, documents, and proctor operations cleared; registrations preserved");
  refreshChapter(ctx.slug);
  return { message: "Event-day data, judging setup, awards, inquiries, and uploaded files were cleared. Registrations and schools were preserved." };
}

export async function setPaymentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const paid = str(fd, "paid") === "1" ? 1 : 0;
  const res = await run(
    `UPDATE registrations SET payment_received = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND chapter_slug = ? AND role = 'student'`,
    paid,
    str(fd, "id"),
    ctx.slug
  );
  if (!res.meta.changes) return { error: "Student not found." };
  await audit(ctx.user.id, ctx.slug, paid ? "payment.received" : "payment.unmarked", str(fd, "id"));
  refreshChapter(ctx.slug);
  return {};
}

export async function setSchoolPaymentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const schoolId = str(fd, "schoolId");
  const paid = bool(fd, "paid") ? 1 : 0;
  const result = await run("UPDATE schools SET payment_received = ?, payment_received_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END, payment_notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", paid, paid, text(fd, "paymentNotes", 500), schoolId, ctx.slug);
  if (!result.meta.changes) return { error: "School not found." };
  await audit(ctx.user.id, ctx.slug, paid ? "school.payment.received" : "school.payment.unmarked", schoolId, text(fd, "paymentNotes", 500));
  refreshChapter(ctx.slug);
  return { message: paid ? "School payment marked received." : "School payment marked unpaid." };
}

export async function setFairSelectionAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const id = str(fd, "id");
  const selected = bool(fd, "selected") ? 1 : 0;
  const reg = await first<{ email: string; first_name: string; school_id: string | null }>("SELECT u.email, u.first_name, r.school_id FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.id = ? AND r.chapter_slug = ? AND r.role = 'student'", id, ctx.slug);
  await run("UPDATE registrations SET fair_selected = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ? AND role = 'student'", selected, id, ctx.slug);
  const chapter = await getChapter(ctx.slug);
  if (reg) {
    await sendEmail(fairSelectionEmail(reg.email, reg.first_name, chapter?.shortName ?? "NJSRS", !!selected, `${await appUrl()}/dashboard/${ctx.slug}`, chapter?.email ?? undefined));
    if (reg.school_id) {
      const sra = await first<{ email: string; first_name: string }>("SELECT u.email, u.first_name FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.school_id = ? AND r.chapter_slug = ? AND r.role = 'sra' AND r.status = 'approved' LIMIT 1", reg.school_id, ctx.slug);
      if (sra) await sendEmail(fairSelectionEmail(sra.email, sra.first_name, chapter?.shortName ?? "NJSRS", !!selected, `${await appUrl()}/dashboard/${ctx.slug}`, chapter?.email ?? undefined));
    }
  }
  await audit(ctx.user.id, ctx.slug, "registration.fair_selection", id, selected ? "selected" : "not selected");
  refreshChapter(ctx.slug);
  return { message: selected ? "Student marked as selected for the fair." : "Fair selection removed." };
}

export async function revealFinalistsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const chapter = await getChapter(ctx.slug);
  const already = await first<{ finalists_revealed: number }>("SELECT finalists_revealed FROM chapters WHERE slug = ?", ctx.slug);
  if (already?.finalists_revealed) return { error: "Finalists have already been revealed." };
  const ready = await first<{ n: number }>("SELECT COUNT(*) AS n FROM registrations WHERE chapter_slug = ? AND role = 'student' AND status = 'approved' AND fair_selected = 1", ctx.slug);
  if (!ready?.n) return { error: "No oral category finalists have been selected yet. Finish and close the oral judging rooms first." };
  await run("UPDATE chapters SET finalists_revealed = 1, finalists_revealed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE slug = ?", ctx.slug);
  const students = await all<{ email: string; first_name: string; fair_selected: number }>("SELECT u.email, u.first_name, r.fair_selected FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.chapter_slug = ? AND r.role = 'student' AND r.status = 'approved'", ctx.slug);
  const dashboardUrl = `${await appUrl()}/dashboard/${ctx.slug}`;
  for (const student of students) await sendEmail(fairSelectionEmail(student.email, student.first_name, chapter?.shortName ?? "NJSRS", !!student.fair_selected, dashboardUrl, chapter?.email ?? undefined));
  await audit(ctx.user.id, ctx.slug, "finalists.reveal", null, `${students.filter((student) => student.fair_selected).length} selected`);
  refreshChapter(ctx.slug); revalidatePath("/live"); revalidatePath("/competition");
  return { message: `Finalists revealed. Sent ${students.length} student notifications.` };
}

export async function sendMissingDocumentRemindersAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const chapter = await getChapter(ctx.slug);
  const rows = await all<{ email: string; first_name: string; school_id: string | null; missing: string }>(`SELECT u.email, u.first_name, r.school_id, GROUP_CONCAT(dr.name, ', ') AS missing
    FROM registrations r JOIN users u ON u.id = r.user_id JOIN document_requirements dr ON dr.chapter_slug = r.chapter_slug AND dr.role = 'student' AND dr.active = 1 AND dr.required = 1 AND dr.stage = 'registration'
    LEFT JOIN documents d ON d.registration_id = r.id AND d.requirement_id = dr.id AND d.status != 'superseded'
    WHERE r.chapter_slug = ? AND r.role = 'student' AND r.status = 'approved' AND d.id IS NULL GROUP BY r.id`, ctx.slug);
  let sent = 0;
  for (const row of rows) {
    const url = `${await appUrl()}/dashboard/${ctx.slug}`;
    await sendEmail(missingDocumentEmail(row.email, row.first_name, chapter?.shortName ?? "NJSRS", row.missing, chapter?.registrationDeadline ?? EVENT_DATES.registration, url, chapter?.email ?? undefined));
    if (row.school_id) {
      const sra = await first<{ email: string; first_name: string }>("SELECT u.email, u.first_name FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.school_id = ? AND r.chapter_slug = ? AND r.role = 'sra' AND r.status = 'approved' LIMIT 1", row.school_id, ctx.slug);
      if (sra) await sendEmail(missingDocumentEmail(sra.email, sra.first_name, chapter?.shortName ?? "NJSRS", `${row.first_name}: ${row.missing}`, chapter?.registrationDeadline ?? EVENT_DATES.registration, url, chapter?.email ?? undefined));
    }
    sent++;
  }
  await audit(ctx.user.id, ctx.slug, "documents.missing_reminders", null, `${sent} students`);
  refreshChapter(ctx.slug);
  return { message: `Sent ${sent} missing-document reminder${sent === 1 ? "" : "s"}.` };
}

export async function updateAdminNotesAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const res = await run(
    "UPDATE registrations SET admin_notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?",
    text(fd, "notes", 5000),
    str(fd, "id"),
    ctx.slug
  );
  if (!res.meta.changes) return { error: "Registration not found." };
  refreshChapter(ctx.slug);
  return { message: "Notes saved." };
}

export async function setProjectCodeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const reg = await loadReg(ctx.slug, str(fd, "id"));
  if (!reg?.project_id) return { error: "Project not found." };
  const code = str(fd, "code", 30).toUpperCase();
  if (code) {
    const clash = await first<{ id: string }>(
      "SELECT id FROM projects WHERE chapter_slug = ? AND project_code = ? AND id != ?",
      ctx.slug,
      code,
      reg.project_id
    );
    if (clash) return { error: `${code} is already used by another project.` };
  }
  await run(
    "UPDATE projects SET project_code = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    code || null,
    reg.project_id
  );
  await audit(ctx.user.id, ctx.slug, "project.code", reg.project_id, code || "(cleared)");
  refreshChapter(ctx.slug);
  return { message: code ? `Project ID set to ${code}.` : "Project ID cleared." };
}

/** Numbers every project with an approved student that doesn't have an ID yet. */
export async function assignProjectCodesAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const prefix = str(fd, "prefix", 10).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!prefix) return { error: "Enter a prefix, e.g. NJ." };

  const existing = await all<{ project_code: string }>(
    "SELECT project_code FROM projects WHERE chapter_slug = ? AND project_code LIKE ?",
    ctx.slug,
    `${prefix}-%`
  );
  let n = existing.reduce((max, p) => {
    const m = p.project_code.match(/-(\d+)$/);
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);

  const projects = await all<{ id: string }>(
    `SELECT p.id FROM projects p WHERE p.chapter_slug = ? AND p.project_code IS NULL AND EXISTS (
       SELECT 1 FROM registrations r WHERE r.project_id = p.id AND r.status = 'approved')
     ORDER BY p.created_at`,
    ctx.slug
  );
  if (!projects.length) return { message: "Every approved project already has an ID." };
  await batch(
    projects.map((p) =>
      stmt(
        "UPDATE projects SET project_code = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        `${prefix}-${String(++n).padStart(3, "0")}`,
        p.id
      )
    )
  );
  await audit(ctx.user.id, ctx.slug, "project.assign_codes", null, `${projects.length} projects, prefix ${prefix}`);
  refreshChapter(ctx.slug);
  return { message: `Assigned IDs to ${projects.length} project${projects.length === 1 ? "" : "s"}.` };
}

export async function changeSchoolAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const reg = await loadReg(ctx.slug, str(fd, "id"));
  if (!reg || reg.role === "judge") return { error: "Registration not found." };
  const school = await first<{ id: string; name: string }>(
    "SELECT id, name FROM schools WHERE id = ? AND chapter_slug = ?",
    str(fd, "schoolId"),
    ctx.slug
  );
  if (!school) return { error: "Select a school." };
  // Teammates must share a school, so move the whole project.
  if (reg.role === "student" && reg.project_id) {
    await run(
      "UPDATE registrations SET school_id = ?, updated_at = CURRENT_TIMESTAMP WHERE project_id = ? AND chapter_slug = ?",
      school.id,
      reg.project_id,
      ctx.slug
    );
  } else {
    await run("UPDATE registrations SET school_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", school.id, reg.id);
  }
  await audit(ctx.user.id, ctx.slug, "registration.school", reg.id, school.name);
  refreshChapter(ctx.slug);
  return { message: `Moved to ${school.name}.` };
}

export async function deleteRegistrationAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const reg = await loadReg(ctx.slug, str(fd, "id"));
  if (!reg) return { error: "Registration not found." };
  await deleteDocumentRecords(reg.id);
  await purgeSignatureObjects(reg.id);
  const statements = [stmt("DELETE FROM registrations WHERE id = ?", reg.id)];
  if (reg.project_id) {
    const others = await first<{ n: number }>(
      "SELECT COUNT(*) AS n FROM registrations WHERE project_id = ? AND id != ?",
      reg.project_id,
      reg.id
    );
    if (!others?.n) statements.push(stmt("DELETE FROM projects WHERE id = ?", reg.project_id));
    else statements.push(stmt("UPDATE projects SET is_team = 0 WHERE id = ?", reg.project_id));
  }
  await batch(statements);
  if (reg.role === "student") {
    const chapter = await getChapter(ctx.slug);
    await sendEmail(projectRemovedEmail(reg.email, reg.first_name, chapter?.shortName ?? "NJSRS", `${await appUrl()}/dashboard/${ctx.slug}`, chapter?.email ?? undefined));
    if (reg.school_id) {
      const sra = await first<{ email: string; first_name: string }>("SELECT u.email, u.first_name FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.school_id = ? AND r.chapter_slug = ? AND r.role = 'sra' AND r.status = 'approved' LIMIT 1", reg.school_id, ctx.slug);
      if (sra) await sendEmail(projectRemovedEmail(sra.email, sra.first_name, chapter?.shortName ?? "NJSRS", `${await appUrl()}/dashboard/${ctx.slug}`, chapter?.email ?? undefined));
    }
  }
  await audit(ctx.user.id, ctx.slug, `${reg.role}.delete`, reg.id, `${reg.first_name} (${reg.email})`);
  refreshChapter(ctx.slug);
  redirect(`/admin/${ctx.slug}/${reg.role === "sra" ? "sras" : `${reg.role}s`}`);
}

export async function sendPaymentRemindersAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const chapter = await getChapter(ctx.slug);
  const rows = await all<{ school_id: string; school_name: string; student_count: number; email: string; first_name: string }>(
    `SELECT s.id AS school_id, s.name AS school_name, COUNT(DISTINCT r.id) AS student_count, u.email, u.first_name
     FROM schools s JOIN registrations r ON r.school_id = s.id AND r.role = 'student' AND r.status NOT IN ('withdrawn','rejected')
     JOIN registrations sr ON sr.school_id = s.id AND sr.role = 'sra' AND sr.status = 'approved'
     JOIN users u ON u.id = sr.user_id
     WHERE s.chapter_slug = ? AND s.payment_received = 0
     GROUP BY s.id, s.name, u.email, u.first_name`,
    ctx.slug
  );
  for (const row of rows) {
    await sendEmail(schoolPaymentReminderEmail(row.email, row.first_name, row.school_name, row.student_count, chapter?.paymentDeadline ?? EVENT_DATES.payment, `${await appUrl()}/dashboard/${ctx.slug}`, chapter?.email ?? undefined));
  }
  await audit(ctx.user.id, ctx.slug, "payment.reminders", null, `${rows.length} reminders`);
  refreshChapter(ctx.slug);
  return { message: `Sent ${rows.length} payment reminder${rows.length === 1 ? "" : "s"}.` };
}

/** Email a set-password (new user) or reset-password (existing) link to someone in this chapter. */
export async function sendPasswordLinkAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const userId = str(fd, "userId");
  const target = await first<{ email: string; password_hash: string | null }>(
    `SELECT u.email, u.password_hash FROM users u WHERE u.id = ? AND (
       EXISTS (SELECT 1 FROM registrations r WHERE r.user_id = u.id AND r.chapter_slug = ?)
       OR EXISTS (SELECT 1 FROM chapter_admins a WHERE a.user_id = u.id AND a.chapter_slug = ?))`,
    userId,
    ctx.slug,
    ctx.slug
  );
  if (!target) return { error: "User not found in this chapter." };
  const chapter = await getChapter(ctx.slug);
  if (target.password_hash) {
    await sendEmail(resetEmail(target.email, await issueResetLink(userId, 60 * 60 * 1000)));
  } else {
    await sendEmail(
      accountInviteEmail(
        target.email,
        `${ctx.user.firstName} ${ctx.user.lastName}`,
        chapter?.shortName ?? "NJSRS",
        await issueResetLink(userId, SEVEN_DAYS),
        chapter?.email ?? undefined
      )
    );
  }
  await audit(ctx.user.id, ctx.slug, "user.password_link", userId, target.email);
  return { message: `Sent a ${target.password_hash ? "password reset" : "set-password"} link to ${target.email}.` };
}

export async function markVerifiedAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const userId = str(fd, "userId");
  const res = await run(
    `UPDATE users SET email_verified_at = COALESCE(email_verified_at, CURRENT_TIMESTAMP)
     WHERE id = ? AND EXISTS (SELECT 1 FROM registrations r WHERE r.user_id = users.id AND r.chapter_slug = ?)`,
    userId,
    ctx.slug
  );
  if (!res.meta.changes) return { error: "User not found in this chapter." };
  await audit(ctx.user.id, ctx.slug, "user.mark_verified", userId);
  refreshChapter(ctx.slug);
  return { message: "Email marked as verified." };
}

/** Admin-created judge (e.g. a scientist who emailed instead of registering). */
export async function addJudgeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const email = normalizeEmail(str(fd, "email", 254));
  const firstName = str(fd, "firstName", 80);
  const lastName = str(fd, "lastName", 80);
  if (!isEmail(email)) return { error: "Enter a valid email." };
  const existing = await findUserByEmail(email);
  if (existing && (await first("SELECT 1 FROM registrations WHERE user_id = ? AND chapter_slug = ?", existing.id, ctx.slug))) {
    return { error: "That person is already registered with this chapter." };
  }
  const u = await findOrInviteUser(email, firstName, lastName);
  if ("error" in u) return { error: u.error };
  const data: Partial<JudgeData> = {
    institution: str(fd, "institution", 200),
    expertise: text(fd, "expertise", 2000),
    notes: "Added by admin",
  };
  const id = newId();
  try {
    await run(
      "INSERT INTO registrations (id, user_id, chapter_slug, role, status, data, reviewed_by, reviewed_at) VALUES (?, ?, ?, 'judge', 'approved', ?, ?, CURRENT_TIMESTAMP)",
      id,
      u.id,
      ctx.slug,
      JSON.stringify(data),
      ctx.user.id
    );
  } catch {
    return { error: "That person is already registered with this chapter." };
  }
  if (u.created) {
    const chapter = await getChapter(ctx.slug);
    await sendEmail(
      accountInviteEmail(
        email,
        `${ctx.user.firstName} ${ctx.user.lastName}`,
        `judge for ${chapter?.shortName ?? "NJSRS"}`,
        await issueResetLink(u.id, SEVEN_DAYS),
        chapter?.email ?? undefined
      )
    );
  }
  await audit(ctx.user.id, ctx.slug, "judge.add", id, email);
  refreshChapter(ctx.slug);
  return { message: `Added ${email} as an approved judge${u.created ? " and emailed them a set-password link" : ""}.`, ok: Date.now() };
}

// ================================================================ schools

export async function addSchoolAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const name = str(fd, "name", 150).replace(/\s+/g, " ");
  const town = str(fd, "town", 80);
  if (!name) return { error: "School name is required." };
  try {
    await run("INSERT INTO schools (id, chapter_slug, name, town) VALUES (?, ?, ?, ?)", newId(), ctx.slug, name, town);
  } catch {
    return { error: "A school with that name already exists." };
  }
  await audit(ctx.user.id, ctx.slug, "school.add", null, name);
  refreshChapter(ctx.slug);
  return { message: `Added ${name}.`, ok: Date.now() };
}

export async function updateSchoolAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const name = str(fd, "name", 150).replace(/\s+/g, " ");
  if (!name) return { error: "School name is required." };
  try {
    const res = await run(
      "UPDATE schools SET name = ?, town = ? WHERE id = ? AND chapter_slug = ?",
      name,
      str(fd, "town", 80),
      str(fd, "id"),
      ctx.slug
    );
    if (!res.meta.changes) return { error: "School not found." };
  } catch {
    return { error: "Another school already has that name. Merge them instead." };
  }
  await audit(ctx.user.id, ctx.slug, "school.update", str(fd, "id"), name);
  refreshChapter(ctx.slug);
  return { message: "Saved." };
}

/** Moves everyone from one school record to another (fixes duplicates like "MHS" vs "Millburn High School"). */
export async function mergeSchoolAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const fromId = str(fd, "id");
  const intoId = str(fd, "into");
  if (!intoId || fromId === intoId) return { error: "Pick a different school to merge into." };
  const schools = await all<{ id: string; name: string }>(
    "SELECT id, name FROM schools WHERE id IN (?, ?) AND chapter_slug = ?",
    fromId,
    intoId,
    ctx.slug
  );
  if (schools.length !== 2) return { error: "School not found." };
  await batch([
    stmt("UPDATE registrations SET school_id = ? WHERE school_id = ?", intoId, fromId),
    stmt("DELETE FROM schools WHERE id = ?", fromId),
  ]);
  const from = schools.find((s) => s.id === fromId)!.name;
  const into = schools.find((s) => s.id === intoId)!.name;
  await audit(ctx.user.id, ctx.slug, "school.merge", fromId, `${from} -> ${into}`);
  refreshChapter(ctx.slug);
  return { message: `Merged ${from} into ${into}.` };
}

export async function deleteSchoolAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const id = str(fd, "id");
  const used = await first<{ n: number }>("SELECT COUNT(*) AS n FROM registrations WHERE school_id = ? AND chapter_slug = ?", id, ctx.slug);
  if (used?.n) return { error: "This school still has registrations. Merge it into another school instead so registration history is preserved." };
  const res = await run("DELETE FROM schools WHERE id = ? AND chapter_slug = ?", id, ctx.slug);
  if (!res.meta.changes) return { error: "School not found." };
  await audit(ctx.user.id, ctx.slug, "school.delete", id);
  refreshChapter(ctx.slug);
  return {};
}

// ================================================================ chapter page & settings

function optionalDate(fd: FormData, key: string, errors: string[], label: string): string | null {
  const v = str(fd, key, 20);
  if (!v) return null;
  if (!isISODate(v)) errors.push(`${label} must be a valid date.`);
  return v;
}

function optionalUrl(fd: FormData, key: string, errors: string[]): string | null {
  const v = str(fd, key, 300);
  if (!v) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    return u.toString().replace(/\/$/, "");
  } catch {
    errors.push("Website must be a full URL starting with https://");
    return null;
  }
}

function chapterPhotos(fd: FormData): string {
  const photos = text(fd, "photos", 20000)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 50)
    .map((line) => {
      const [src, ...captionParts] = line.split("|");
      return { src: src.trim(), caption: captionParts.join("|").trim() };
    })
    .filter((photo) => /^(https?:\/\/|\/)/.test(photo.src));
  return JSON.stringify(photos);
}

export async function updateChapterPageAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const errors: string[] = [];
  const description = text(fd, "description", 1000);
  const contactEmail = normalizeEmail(str(fd, "email", 254));
  if (!description) errors.push("A short description is required.");
  if (contactEmail && !isEmail(contactEmail)) errors.push("Contact email isn't valid.");
  const site = optionalUrl(fd, "site", errors);
  if (errors.length) return { error: errors.join(" ") };

  await run(
    `UPDATE chapters SET description = ?, about = ?, local_rules = ?, photos = ?, contact_email = ?, site = ?, founded = ?,
       updated_at = CURRENT_TIMESTAMP
     WHERE slug = ?`,
    description,
    text(fd, "about", 20000),
    text(fd, "localRules", 20000),
    chapterPhotos(fd),
    contactEmail || null,
    site,
    str(fd, "founded", 20) || null,
    ctx.slug
  );
  await audit(ctx.user.id, ctx.slug, "chapter.page");
  refreshChapter(ctx.slug);
  revalidatePath("/", "layout");
  return { message: "NJSRS page saved." };
}

export async function updateChapterEventSettingsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const errors: string[] = [];
  const eventDate = optionalDate(fd, "eventDate", errors, "Event date");
  const registrationOpenDate = optionalDate(fd, "registrationOpenDate", errors, "Registration opening date");
  const deadline = optionalDate(fd, "registrationDeadline", errors, "Registration deadline");
  const judgingStart = optionalDate(fd, "preliminaryJudgingStart", errors, "Preliminary judging start");
  const judgingEnd = optionalDate(fd, "preliminaryJudgingEnd", errors, "Preliminary judging end");
  const paymentDeadline = optionalDate(fd, "paymentDeadline", errors, "Payment deadline");
  const internalReviewDeadline = optionalDate(fd, "internalReviewDeadline", errors, "Internal review deadline");
  const finalistSelectionDate = optionalDate(fd, "finalistSelectionDate", errors, "Fair participant selection date");
  const presentationDeadline = optionalDate(fd, "presentationDeadline", errors, "Final presentation deadline");
  const schedule = text(fd, "eventSchedule", 12000).split("\n").map((line) => line.split("|").map((part) => part.trim())).filter((parts) => parts.length >= 3 && parts[0] && parts[1] && parts[2]).slice(0, 12).map(([time, title, description]) => ({ time, title, description }));
  if (errors.length) return { error: errors.join(" ") };
  await run(`UPDATE chapters SET announcement = ?, event_date = ?, event_details = ?, registration_open_date = ?, registration_deadline = ?, preliminary_judging_start = ?, preliminary_judging_end = ?, payment_deadline = ?, internal_review_deadline = ?, finalist_selection_date = ?, presentation_deadline = ?, event_schedule = ?, special_awards = ?, student_fee = ?, venue = ?, updated_at = CURRENT_TIMESTAMP WHERE slug = ?`,
    text(fd, "announcement", 2000), eventDate, str(fd, "eventDetails", 200), registrationOpenDate, deadline, judgingStart, judgingEnd, paymentDeadline, internalReviewDeadline, finalistSelectionDate, presentationDeadline, JSON.stringify(schedule), text(fd, "specialAwards", 5000) || null, str(fd, "studentFee", 100), str(fd, "venue", 300) || null, ctx.slug);
  await run("UPDATE document_requirements SET deadline = ? WHERE chapter_slug = ? AND role = 'student' AND stage = 'finalist' AND input_type = 'link'", presentationDeadline, ctx.slug);
  await audit(ctx.user.id, ctx.slug, "chapter.event_settings");
  refreshChapter(ctx.slug); revalidatePath("/competition"); revalidatePath(`/admin/${ctx.slug}/settings`);
  return { message: "Event dates and settings saved." };
}

export async function updateRegistrationSettingsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const availability = text(fd, "judgeAvailability", 3000)
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
  await run(
    `UPDATE chapters SET student_reg_open = ?, sra_reg_open = ?, judge_reg_open = ?, judge_availability = ?,
     updated_at = CURRENT_TIMESTAMP WHERE slug = ?`,
    bool(fd, "studentOpen") ? 1 : 0,
    bool(fd, "sraOpen") ? 1 : 0,
    bool(fd, "judgeOpen") ? 1 : 0,
    JSON.stringify(availability),
    ctx.slug
  );
  await audit(
    ctx.user.id,
    ctx.slug,
    "chapter.settings",
    null,
    `student=${bool(fd, "studentOpen")} sra=${bool(fd, "sraOpen")} judge=${bool(fd, "judgeOpen")}`
  );
  refreshChapter(ctx.slug);
  revalidatePath("/", "layout");
  return { message: "Registration settings saved." };
}

export async function updateChapterCategoriesAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await chapterAdmin(fd);
  if (!ctx) return DENIED;
  const categories = [...new Set(
    text(fd, "categories", 5000)
      .split("\n")
      .map((category) => category.trim())
      .filter(Boolean)
  )].slice(0, 30);
  await run(
    "UPDATE chapters SET categories = ?, updated_at = CURRENT_TIMESTAMP WHERE slug = ?",
    JSON.stringify(categories),
    ctx.slug
  );
  await audit(ctx.user.id, ctx.slug, "chapter.categories");
  revalidatePath(`/admin/${ctx.slug}/categories`);
  revalidatePath(`/register/${ctx.slug}/student`);
  revalidatePath(`/dashboard/${ctx.slug}`);
  return { message: categories.length ? "Project categories saved." : "Categories cleared; the NJSRS defaults are now used." };
}

// ================================================================ national: chapters

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function createChapterAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await nationalAdmin();
  if (!user) return { error: "Only national admins can create chapters." };
  const slug = str(fd, "slug", 60).toLowerCase();
  const subdomain = str(fd, "subdomain", 30).toLowerCase();
  const name = str(fd, "name", 80);
  const shortName = str(fd, "shortName", 20);
  const fullName = str(fd, "fullName", 150);
  const errors: string[] = [];
  if (!SLUG_RE.test(slug)) errors.push("Slug must be lowercase letters, numbers and dashes (e.g. new-york).");
  if (["student", "sra", "judge", "users", "chapters", "activity", "new"].includes(slug)) errors.push("That slug is reserved.");
  if (subdomain && !SLUG_RE.test(subdomain)) errors.push("Subdomain must be lowercase letters, numbers and dashes.");
  if (!name || !shortName || !fullName) errors.push("Name, short name and full name are required.");
  if (errors.length) return { error: errors.join(" ") };
  try {
    await run(
      `INSERT INTO chapters (slug, subdomain, name, short_name, full_name, description, judge_availability, published)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      slug,
      subdomain || null,
      name,
      shortName,
      fullName,
      `${fullName} is the ${name} chapter of NJSRS.`,
      JSON.stringify(["In Person (Full Day)", "In Person (Morning Only)", "Remote (Morning Only)"])
    );
  } catch {
    return { error: "A chapter with that slug or subdomain already exists." };
  }
  await audit(user.id, slug, "chapter.create", slug, fullName);
  revalidatePath("/admin", "layout");
  redirect(`/admin/${slug}/settings`);
}

export async function updateChapterIdentityAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await nationalAdmin();
  if (!user) return { error: "Only national admins can change chapter names, subdomains or visibility." };
  const slug = str(fd, "chapter");
  const subdomain = str(fd, "subdomain", 30).toLowerCase();
  const name = str(fd, "name", 80);
  const shortName = str(fd, "shortName", 20);
  const fullName = str(fd, "fullName", 150);
  const sortOrder = Number.parseInt(str(fd, "sortOrder", 6) || "0", 10);
  if (!name || !shortName || !fullName) return { error: "Name, short name and full name are required." };
  if (subdomain && !SLUG_RE.test(subdomain)) return { error: "Subdomain must be lowercase letters, numbers and dashes." };
  try {
    const res = await run(
      `UPDATE chapters SET name = ?, short_name = ?, full_name = ?, subdomain = ?, published = ?, sort_order = ?,
       updated_at = CURRENT_TIMESTAMP WHERE slug = ?`,
      name,
      shortName,
      fullName,
      subdomain || null,
      bool(fd, "published") ? 1 : 0,
      Number.isFinite(sortOrder) ? sortOrder : 0,
      slug
    );
    if (!res.meta.changes) return { error: "Chapter not found." };
  } catch {
    return { error: "Another chapter already uses that subdomain." };
  }
  await audit(user.id, slug, "chapter.identity", null, `published=${bool(fd, "published")}`);
  refreshChapter(slug);
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function deleteChapterAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await nationalAdmin();
  if (!user) return { error: "Only national admins can delete chapters." };
  const slug = str(fd, "chapter");
  if (str(fd, "confirm") !== slug) return { error: `Type "${slug}" to confirm.` };
  const used = await first<{ n: number }>("SELECT COUNT(*) AS n FROM registrations WHERE chapter_slug = ?", slug);
  if (used?.n) return { error: "This chapter has registrations. Unpublish it instead, or delete the registrations first." };
  await run("DELETE FROM chapters WHERE slug = ?", slug);
  await audit(user.id, null, "chapter.delete", slug);
  revalidatePath("/", "layout");
  redirect("/admin");
}

// ================================================================ national: admins & users

export async function addChapterAdminAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await nationalAdmin();
  if (!user) return { error: "Only national admins can add chapter admins." };
  const slug = str(fd, "chapter");
  if (!(await getChapter(slug))) return { error: "Chapter not found." };
  const email = normalizeEmail(str(fd, "email", 254));
  if (!isEmail(email)) return { error: "Enter a valid email." };
  const u = await findOrInviteUser(email, str(fd, "firstName", 80), str(fd, "lastName", 80), true);
  if ("error" in u) return { error: u.error };
  await run("INSERT OR IGNORE INTO chapter_admins (user_id, chapter_slug) VALUES (?, ?)", u.id, slug);
  if (!u.created) {
    const chapter = await getChapter(slug);
    await sendEmail({
      to: email,
      subject: `You're now an admin for ${chapter?.shortName ?? slug}`,
      text: `${user.firstName} ${user.lastName} made you an admin for ${chapter?.fullName ?? slug} on NJSRS.\n\nOpen the admin panel: ${await appUrl()}/admin/${slug}\n\nIf this is unexpected, contact contact@njsrs.org.`,
    });
  }
  if (u.created) {
    // Invited admins prove email ownership by setting their password from the link.
    const chapter = await getChapter(slug);
    await sendEmail(
      accountInviteEmail(
        email,
        `${user.firstName} ${user.lastName}`,
        `admin for ${chapter?.shortName ?? slug}`,
        await issueResetLink(u.id, SEVEN_DAYS)
      )
    );
  }
  await audit(user.id, slug, "admin.add", u.id, email);
  refreshChapter(slug);
  return {
    message: u.created
      ? `Created an account for ${email} and emailed a set-password link.`
      : `${email} is now an admin of this chapter.`,
    ok: Date.now(),
  };
}

export async function removeChapterAdminAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await nationalAdmin();
  if (!user) return { error: "Only national admins can remove chapter admins." };
  const slug = str(fd, "chapter");
  const userId = str(fd, "userId");
  await run("DELETE FROM chapter_admins WHERE user_id = ? AND chapter_slug = ?", userId, slug);
  await audit(user.id, slug, "admin.remove", userId);
  refreshChapter(slug);
  return {};
}

export async function setNationalAdminAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await nationalAdmin();
  if (!user) return { error: "Only national admins can do this." };
  const userId = str(fd, "userId");
  const on = str(fd, "on") === "1";
  if (userId === user.id && !on) return { error: "You can't remove your own national admin access." };
  await run("UPDATE users SET is_national_admin = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", on ? 1 : 0, userId);
  await audit(user.id, null, on ? "national_admin.grant" : "national_admin.revoke", userId);
  revalidatePath("/admin", "layout");
  return { message: on ? "Granted national admin." : "Revoked national admin." };
}

export async function addNationalAdminAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await nationalAdmin();
  if (!user) return { error: "Only national admins can do this." };
  const email = normalizeEmail(str(fd, "email", 254));
  if (!isEmail(email)) return { error: "Enter a valid email." };
  const u = await findOrInviteUser(email, str(fd, "firstName", 80), str(fd, "lastName", 80), true);
  if ("error" in u) return { error: u.error };
  await run("UPDATE users SET is_national_admin = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?", u.id);
  if (!u.created) {
    await sendEmail({
      to: email,
      subject: "You're now an NJSRS national admin",
      text: `${user.firstName} ${user.lastName} made you a national admin on NJSRS.\n\nOpen the admin panel: ${await appUrl()}/admin\n\nIf this is unexpected, contact contact@njsrs.org.`,
    });
  }
  if (u.created) {
    await sendEmail(
      accountInviteEmail(email, `${user.firstName} ${user.lastName}`, "NJSRS national admin", await issueResetLink(u.id, SEVEN_DAYS))
    );
  }
  await audit(user.id, null, "national_admin.grant", u.id, email);
  revalidatePath("/admin", "layout");
  return { message: `${email} is now a national admin.`, ok: Date.now() };
}

export async function setUserDisabledAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await nationalAdmin();
  if (!user) return { error: "Only national admins can do this." };
  const userId = str(fd, "userId");
  const disabled = str(fd, "disabled") === "1";
  if (userId === user.id) return { error: "You can't disable your own account." };
  await run("UPDATE users SET disabled = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", disabled ? 1 : 0, userId);
  if (disabled) await destroyAllSessions(userId);
  await audit(user.id, null, disabled ? "user.disable" : "user.enable", userId);
  revalidatePath(`/admin/users/${userId}`);
  return { message: disabled ? "Account disabled and signed out everywhere." : "Account re-enabled." };
}

export async function nationalUserActionsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await nationalAdmin();
  if (!user) return { error: "Only national admins can do this." };
  const userId = str(fd, "userId");
  const target = await first<{ email: string; password_hash: string | null }>(
    "SELECT email, password_hash FROM users WHERE id = ?",
    userId
  );
  if (!target) return { error: "User not found." };
  const op = str(fd, "op");
  if (op === "verify") {
    await run("UPDATE users SET email_verified_at = COALESCE(email_verified_at, CURRENT_TIMESTAMP) WHERE id = ?", userId);
    await audit(user.id, null, "user.mark_verified", userId);
    revalidatePath(`/admin/users/${userId}`);
    return { message: "Email marked verified." };
  }
  if (op === "link") {
    const link = await issueResetLink(userId, target.password_hash ? 60 * 60 * 1000 : SEVEN_DAYS);
    await sendEmail(
      target.password_hash
        ? resetEmail(target.email, link)
        : accountInviteEmail(target.email, `${user.firstName} ${user.lastName}`, "NJSRS", link)
    );
    await audit(user.id, null, "user.password_link", userId, target.email);
    return { message: `Sent a password link to ${target.email}.` };
  }
  if (op === "email") {
    const email = normalizeEmail(str(fd, "email", 254));
    if (!isEmail(email)) return { error: "Enter a valid email." };
    if (await findUserByEmail(email)) return { error: "Another account already uses that email." };
    try {
      await run("UPDATE users SET email = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", email, userId);
    } catch {
      return { error: "Another account already uses that email." };
    }
    // Outstanding codes/links were sent to the old address.
    await run("DELETE FROM auth_codes WHERE user_id = ?", userId);
    await audit(user.id, null, "user.email", userId, `${target.email} -> ${email}`);
    revalidatePath(`/admin/users/${userId}`);
    return { message: `Email changed to ${email}.` };
  }
  return { error: "Unknown action." };
}
