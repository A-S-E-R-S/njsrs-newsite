"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { appUrl, sendEmail, documentReviewEmail } from "@/lib/email";
import { audit, first, run } from "@/lib/db";
import { deleteDocumentRecord } from "@/lib/documents";
import { getSchoolSras } from "@/lib/registrations";
import { type ActionState, str, text } from "@/lib/form";

const statuses = ["submitted", "under_review", "needs_revision", "accepted", "rejected"] as const;

export async function reviewDocumentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to review documents." };
  const id = str(fd, "id");
  const status = str(fd, "status");
  const notes = text(fd, "reviewNotes", 3000);
  if (!statuses.includes(status as (typeof statuses)[number])) return { error: "Choose a valid review status." };
  if ((status === "needs_revision" || status === "rejected") && !notes) return { error: "Add feedback before returning a document." };
  const row = await first<{ user_id: string; registration_id: string; original_name: string; school_id: string | null }>(
    `SELECT d.user_id, d.registration_id, d.original_name, r.school_id
     FROM documents d LEFT JOIN registrations r ON r.id = d.registration_id
     WHERE d.id = ? AND d.chapter_slug = ?`, id, chapter
  );
  if (!row) return { error: "Document not found." };
  await run("UPDATE documents SET status = ?, review_notes = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", status, notes, ctx.user.id, id, chapter);
  const recipient = await first<{ email: string; first_name: string }>("SELECT email, first_name FROM users WHERE id = ?", row.user_id);
  if (recipient) {
    await sendEmail(documentReviewEmail(recipient.email, recipient.first_name, chapter, row.original_name, status, notes, `${await appUrl()}/dashboard/${chapter}`));
  }
  if (row.school_id) {
    const sras = await getSchoolSras(row.school_id, true);
    for (const sra of sras) await sendEmail(documentReviewEmail(sra.email, sra.first_name, chapter, row.original_name, status, notes, `${await appUrl()}/dashboard/${chapter}`));
  }
  revalidatePath(`/admin/${chapter}/documents`);
  revalidatePath(`/dashboard/${chapter}`);
  return { message: "Document review saved." };
}

export async function reviewSoaAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to review SOAs." };
  const id = str(fd, "id");
  const status = str(fd, "status");
  const notes = text(fd, "reviewNotes", 3000);
  if (!["under_review", "needs_revision", "accepted"].includes(status)) return { error: "Choose a valid SOA review status." };
  if (status === "needs_revision" && !notes) return { error: "Add feedback before returning an SOA." };
  const row = await first<{ id: string; user_id: string }>("SELECT id, user_id FROM registrations WHERE id = ? AND chapter_slug = ? AND role = 'student' AND soa_completed_at IS NOT NULL", id, chapter);
  if (!row) return { error: "Completed SOA not found." };
  await run("UPDATE registrations SET soa_review_status = ?, soa_review_notes = ?, soa_reviewed_by = ?, soa_reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?", status, notes, ctx.user.id, id);
  const recipient = await first<{ email: string; first_name: string }>("SELECT email, first_name FROM users WHERE id = ?", row.user_id);
  if (recipient) await sendEmail(documentReviewEmail(recipient.email, recipient.first_name, chapter, "Statement of Outside Assistance", status, notes, `${await appUrl()}/dashboard/${chapter}`));
  await audit(ctx.user.id, chapter, "soa.review", id, status);
  revalidatePath(`/admin/${chapter}/review`);
  revalidatePath(`/dashboard/${chapter}`);
  return { message: "SOA review saved.", ok: Date.now() };
}

export async function unlockDocumentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to unlock documents." };
  const id = str(fd, "id");
  const row = await first<{ registration_id: string; requirement_id: string; original_name: string }>(
    "SELECT registration_id, requirement_id, original_name FROM documents WHERE id = ? AND chapter_slug = ?", id, chapter
  );
  if (!row) return { error: "Document not found." };
  await run(
    `INSERT INTO document_edit_unlocks (registration_id, requirement_id, unlocked_by, unlocked_at)
     VALUES (?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(registration_id, requirement_id) DO UPDATE SET unlocked_by = excluded.unlocked_by, unlocked_at = CURRENT_TIMESTAMP`,
    row.registration_id, row.requirement_id, ctx.user.id
  );
  await audit(ctx.user.id, chapter, "document.unlock", id, row.original_name);
  revalidatePath(`/admin/${chapter}/documents`);
  revalidatePath(`/dashboard/${chapter}`);
  return { message: "This requirement was unlocked for one student correction." };
}

export async function unlockSoaAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to unlock SOAs." };
  const id = str(fd, "id");
  const row = await first<{ id: string }>("SELECT id FROM registrations WHERE id = ? AND chapter_slug = ? AND role = 'student'", id, chapter);
  if (!row) return { error: "Student registration not found." };
  await run("UPDATE registrations SET soa_edit_unlocked = 1, soa_edit_unlocked_by = ?, soa_edit_unlocked_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?", ctx.user.id, id);
  await audit(ctx.user.id, chapter, "soa.unlock", id);
  revalidatePath(`/admin/${chapter}/review`);
  revalidatePath(`/dashboard/${chapter}`);
  return { message: "The SOA was unlocked for one correction." };
}

export async function clearDocumentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to clear documents." };
  const id = str(fd, "id");
  const row = await first<{ registration_id: string | null; registration_status: string | null; original_name: string }>(
    `SELECT d.registration_id, r.status AS registration_status, d.original_name
     FROM documents d LEFT JOIN registrations r ON r.id = d.registration_id
     WHERE d.id = ? AND d.chapter_slug = ?`, id, chapter
  );
  if (!row) return { error: "Document not found." };
  if (row.registration_id && row.registration_status !== "withdrawn" && row.registration_status !== "rejected") {
    return { error: "This student is still active. Remove or withdraw the student first before clearing their documents." };
  }
  await deleteDocumentRecord(id);
  await audit(ctx.user.id, chapter, "document.clear", id, row.original_name);
  revalidatePath(`/admin/${chapter}/review`);
  revalidatePath(`/admin/${chapter}/documents`);
  revalidatePath(`/dashboard/${chapter}`);
  return { message: "Document cleared from the database and storage.", ok: Date.now() };
}
