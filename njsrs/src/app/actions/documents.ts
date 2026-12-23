"use server";

import { redirect } from "next/navigation";
import { getCurrentUser, rateLimit } from "@/lib/auth";
import { all, first, env, newId, run } from "@/lib/db";
import { getChapter, isDatePastInEastern } from "@/lib/chapters";
import { safeDocumentName } from "@/lib/documents";
import type { ActionState } from "@/lib/form";

const MAX_FALLBACK_BYTES = 25 * 1024 * 1024;

export async function uploadDocumentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const chapterSlug = typeof fd.get("chapter") === "string" ? String(fd.get("chapter")) : "";
  const requirementId = typeof fd.get("requirementId") === "string" ? String(fd.get("requirementId")) : "";
  const files = fd.getAll("file").filter((value): value is File => value instanceof File && value.size > 0);
  if (!user || !chapterSlug || !requirementId) return { error: "Choose a document requirement and sign in first." };
  if (!(await rateLimit(`document-upload:${user.id}`, 30, 60 * 60 * 1000))) return { error: "Too many uploads. Please wait before trying again." };
  const chapter = await getChapter(chapterSlug);
  if (!chapter) return { error: "That event could not be found." };
  const userId = user.id;
  const requirement = await first<{ id: string; role: string; max_bytes: number; allowed_extensions: string; active: number; input_type: string; max_files: number; total_max_bytes: number; deadline: string | null }>(
    "SELECT id, role, max_bytes, allowed_extensions, active, input_type, max_files, total_max_bytes, deadline FROM document_requirements WHERE id = ? AND chapter_slug = ? AND active = 1",
    requirementId, chapterSlug
  );
  if (!requirement) return { error: "That document requirement is no longer active. Refresh the page." };
  const link = typeof fd.get("sourceUrl") === "string" ? String(fd.get("sourceUrl")).trim() : "";
  if (requirement.input_type === "link") {
    let validSlidesUrl = false;
    try {
      const url = new URL(link);
      validSlidesUrl = url.protocol === "https:" && url.hostname.toLowerCase() === "docs.google.com" && /^\/presentation\/d\/[A-Za-z0-9_-]+(?:\/[^\s?]*)?(?:\?[^\s]*)?$/.test(url.pathname + url.search);
    } catch {
      validSlidesUrl = false;
    }
    if (!validSlidesUrl) return { error: "Enter a Google Slides presentation link in this format: https://docs.google.com/presentation/d/your-file-id/edit" };
  } else {
    const allowed = requirement.allowed_extensions.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!files.length) return { error: "Choose a file to upload." };
    if (files.length > requirement.max_files) return { error: `Upload no more than ${requirement.max_files} file${requirement.max_files === 1 ? "" : "s"} for this requirement.` };
    const maxBytes = requirement.max_bytes || MAX_FALLBACK_BYTES;
    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    if (totalBytes > requirement.total_max_bytes) return { error: `These files exceed the total limit of ${Math.round(requirement.total_max_bytes / (1024 * 1024))} MB.` };
    for (const file of files) {
      const extension = file.name.toLowerCase().split(".").pop() ?? "";
      if (!allowed.includes(extension)) return { error: `Upload one of these file types: ${allowed.join(", ")}.` };
      if (file.size > maxBytes) return { error: `${file.name} exceeds the per-file limit of ${Math.round(maxBytes / (1024 * 1024))} MB.` };
    }
  }
  const registration = await first<{ id: string }>(
    "SELECT id FROM registrations WHERE user_id = ? AND chapter_slug = ? AND status != 'withdrawn' LIMIT 1",
    userId, chapterSlug
  );
  if (!registration || requirement.role !== "student") return { error: "Only the registered student can upload this document." };
  const deadlinePassed = isDatePastInEastern(requirement.deadline ?? chapter.registrationDeadline);
  const unlocked = deadlinePassed && await first<{ requirement_id: string }>(
    "SELECT requirement_id FROM document_edit_unlocks WHERE registration_id = ? AND requirement_id = ?",
    registration.id, requirementId
  );
  if (deadlinePassed && !unlocked) return { error: "This requirement is past its deadline. Ask an administrator to unlock this item if a correction is needed." };
  const studentComment = typeof fd.get("studentComment") === "string" ? String(fd.get("studentComment")).trim().slice(0, 2000) : "";
  const current = await first<{ count: number; bytes: number }>(
    "SELECT COUNT(*) AS count, COALESCE(SUM(size_bytes), 0) AS bytes FROM documents WHERE user_id = ? AND requirement_id = ? AND status != 'superseded'",
    userId, requirementId
  );
  if (requirement.input_type === "file" && !studentComment && (current?.count ?? 0) + files.length > requirement.max_files) return { error: `You already have ${current?.count ?? 0} file${current?.count === 1 ? "" : "s"} here. Add a replacement note when replacing a reviewed file.` };
  if (requirement.input_type === "file" && !studentComment && (current?.bytes ?? 0) + files.reduce((sum, file) => sum + file.size, 0) > requirement.total_max_bytes) return { error: "The total file limit for this requirement would be exceeded." };
  const uploads = requirement.input_type === "link" ? [{ id: newId(), file: null as File | null }] : files.map((file) => ({ id: newId(), file }));
  const uploadedKeys: string[] = [];
  try {
    await run(
      "UPDATE documents SET status = 'superseded', updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND requirement_id = ? AND status != 'superseded' AND ? = 1",
      userId, requirementId, studentComment ? 1 : 0
    );
    for (const upload of uploads) {
      const key = upload.file ? `documents/${chapterSlug}/${userId}/${upload.id}/${safeDocumentName(upload.file.name)}` : `links/${chapterSlug}/${userId}/${upload.id}`;
      if (upload.file) await env().UPLOADS.put(key, await upload.file.arrayBuffer(), { httpMetadata: { contentType: upload.file.type || "application/octet-stream" } });
      uploadedKeys.push(key);
      await run(
        `INSERT INTO documents (id, requirement_id, chapter_slug, user_id, registration_id, r2_key, original_name, content_type, size_bytes, source_url, student_comment)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        upload.id, requirementId, chapterSlug, userId, registration.id, key, upload.file ? upload.file.name.slice(0, 255) : "Google Slides link", upload.file ? upload.file.type || "application/octet-stream" : "text/uri-list", upload.file?.size ?? 0, upload.file ? null : link, studentComment
      );
    }
    // Keep the current submission plus exactly one prior version. Older
    // superseded rows and their private R2 objects are removed immediately.
    const oldVersions = await all<{ id: string; r2_key: string }>(
      "SELECT id, r2_key FROM documents WHERE registration_id = ? AND requirement_id = ? AND status = 'superseded' ORDER BY updated_at DESC, created_at DESC",
      registration.id, requirementId
    );
    for (const old of oldVersions.slice(1)) {
      await env().UPLOADS.delete(old.r2_key).catch(() => undefined);
      await run("DELETE FROM documents WHERE id = ? AND status = 'superseded'", old.id);
    }
    if (deadlinePassed && unlocked) {
      await run("DELETE FROM document_edit_unlocks WHERE registration_id = ? AND requirement_id = ?", registration.id, requirementId);
    }
  } catch (error) {
    for (const key of uploadedKeys) await env().UPLOADS.delete(key).catch(() => undefined);
    console.error("document upload failed", error);
    return { error: "The upload could not be saved. Please try again." };
  }
  redirect(`/dashboard/${chapterSlug}`);
}

export async function removeDocumentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const chapterSlug = typeof fd.get("chapter") === "string" ? String(fd.get("chapter")) : "";
  const id = typeof fd.get("id") === "string" ? String(fd.get("id")) : "";
  if (!user || !chapterSlug || !id) return { error: "Sign in before removing a document." };
  const chapter = await getChapter(chapterSlug);
  if (!chapter) return { error: "That event could not be found." };
  const document = await first<{ id: string; user_id: string; registration_id: string; requirement_id: string; r2_key: string; deadline: string | null }>(
    `SELECT d.id, d.user_id, d.registration_id, d.requirement_id, d.r2_key, dr.deadline
     FROM documents d JOIN document_requirements dr ON dr.id = d.requirement_id
     WHERE d.id = ? AND d.chapter_slug = ?`, id, chapterSlug
  );
  if (!document || document.user_id !== user.id) return { error: "That document could not be found." };
  const deadlinePassed = isDatePastInEastern(document.deadline ?? chapter.registrationDeadline);
  if (deadlinePassed) {
    const unlocked = await first("SELECT requirement_id FROM document_edit_unlocks WHERE registration_id = ? AND requirement_id = ?", document.registration_id, document.requirement_id);
    if (!unlocked) return { error: "This item is past its deadline. Ask an administrator to unlock it before removing it." };
  }
  await env().UPLOADS.delete(document.r2_key).catch(() => undefined);
  await run("DELETE FROM documents WHERE id = ? AND user_id = ?", id, user.id);
  if (deadlinePassed) await run("DELETE FROM document_edit_unlocks WHERE registration_id = ? AND requirement_id = ?", document.registration_id, document.requirement_id);
  redirect(`/dashboard/${chapterSlug}`);
}
