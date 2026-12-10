"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { first, env, newId, run } from "@/lib/db";
import { getChapter } from "@/lib/chapters";
import { safeDocumentName } from "@/lib/documents";
import type { ActionState } from "@/lib/form";

const MAX_FALLBACK_BYTES = 25 * 1024 * 1024;

export async function uploadDocumentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const chapterSlug = typeof fd.get("chapter") === "string" ? String(fd.get("chapter")) : "";
  const requirementId = typeof fd.get("requirementId") === "string" ? String(fd.get("requirementId")) : "";
  const file = fd.get("file");
  if (!user || !chapterSlug || !requirementId) return { error: "Choose a document requirement and sign in first." };
  const chapter = await getChapter(chapterSlug);
  if (!chapter) return { error: "That event could not be found." };
  const userId = user.id;
  const requirement = await first<{ id: string; max_bytes: number; allowed_extensions: string; active: number; input_type: string }>(
    "SELECT id, max_bytes, allowed_extensions, active, input_type FROM document_requirements WHERE id = ? AND chapter_slug = ? AND active = 1",
    requirementId, chapterSlug
  );
  if (!requirement) return { error: "That document requirement is no longer active. Refresh the page." };
  const link = typeof fd.get("sourceUrl") === "string" ? String(fd.get("sourceUrl")).trim() : "";
  if (requirement.input_type === "link") {
    if (!/^https:\/\/(docs\.google\.com|drive\.google\.com)\//i.test(link)) return { error: "Enter a Google Slides or Google Drive link using https://." };
  } else {
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };
    const extension = file.name.toLowerCase().split(".").pop() ?? "";
    const allowed = requirement.allowed_extensions.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!allowed.includes(extension)) return { error: `Upload one of these file types: ${allowed.join(", ")}.` };
    const maxBytes = requirement.max_bytes || MAX_FALLBACK_BYTES;
    if (file.size > maxBytes) return { error: `That file is too large. The limit is ${Math.round(maxBytes / (1024 * 1024))} MB.` };
  }
  const registration = await first<{ id: string }>(
    "SELECT id FROM registrations WHERE user_id = ? AND chapter_slug = ? AND status != 'withdrawn' LIMIT 1",
    userId, chapterSlug
  );
  if (!registration) return { error: "Register for the event before uploading documents." };
  const id = newId();
  const studentComment = typeof fd.get("studentComment") === "string" ? String(fd.get("studentComment")).trim().slice(0, 2000) : "";
  const key = file instanceof File ? `documents/${chapterSlug}/${userId}/${id}/${safeDocumentName(file.name)}` : `links/${chapterSlug}/${userId}/${id}`;
  try {
    if (file instanceof File) await env().UPLOADS.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
    await run(
      "UPDATE documents SET status = 'superseded', updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND requirement_id = ? AND status != 'superseded'",
      userId, requirementId
    );
    await run(
      `INSERT INTO documents (id, requirement_id, chapter_slug, user_id, registration_id, r2_key, original_name, content_type, size_bytes, source_url, student_comment)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, requirementId, chapterSlug, userId, registration.id, key, file instanceof File ? file.name.slice(0, 255) : "Google Slides link", file instanceof File ? file.type || "application/octet-stream" : "text/uri-list", file instanceof File ? file.size : 0, file instanceof File ? null : link, studentComment
    );
  } catch (error) {
    try { await env().UPLOADS.delete(key); } catch { /* best effort cleanup */ }
    console.error("document upload failed", error);
    return { error: "The upload could not be saved. Please try again." };
  }
  redirect(`/dashboard/${chapterSlug}`);
}
