"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { all, audit, env, first, newId, run } from "@/lib/db";
import { formatBytes, purgeDocumentObjects, safeDocumentName } from "@/lib/documents";
import { getChapter, isDatePastInEastern } from "@/lib/chapters";
import { type ActionState, str, text } from "@/lib/form";

export async function saveDocumentRequirementAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to manage document requirements." };
  const id = str(fd, "id") || newId();
  const name = str(fd, "name", 160);
  const role = str(fd, "role");
  const kind = str(fd, "kind");
  const maxMb = Number(str(fd, "maxMb"));
  const maxFiles = Math.max(1, Math.min(20, Number(str(fd, "maxFiles")) || 1));
  const totalMb = Number(str(fd, "totalMb"));
  const stage = str(fd, "stage") === "finalist" ? "finalist" : "registration";
  const inputType = str(fd, "inputType") === "link" ? "link" : "file";
  if (!name || !["student", "sra", "judge"].includes(role) || !["presentation", "soa", "irb", "other"].includes(kind)) return { error: "Name, audience, and document type are required." };
  if (!Number.isFinite(maxMb) || maxMb < 1 || maxMb > 100 || !Number.isFinite(totalMb) || totalMb < 1 || totalMb > 250) return { error: "Choose a per-file limit from 1–100 MB and a total limit from 1–250 MB." };
  await run(
    `INSERT INTO document_requirements (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, active, sort_order, stage, input_type, max_files, total_max_bytes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET role=excluded.role, name=excluded.name, description=excluded.description, kind=excluded.kind,
       required=excluded.required, deadline=excluded.deadline, allowed_extensions=excluded.allowed_extensions,
       max_bytes=excluded.max_bytes, active=1, sort_order=excluded.sort_order, stage=excluded.stage, input_type=excluded.input_type, max_files=excluded.max_files, total_max_bytes=excluded.total_max_bytes, updated_at=unixepoch()`,
    id, chapter, role, name, text(fd, "description", 1000), kind, fd.get("required") ? 1 : 0,
    str(fd, "deadline") || null, str(fd, "extensions", 200), inputType === "link" ? 0 : Math.round(maxMb * 1024 * 1024), Number(str(fd, "sortOrder")) || 0, stage, inputType, inputType === "link" ? 1 : maxFiles, inputType === "link" ? 0 : Math.round(totalMb * 1024 * 1024)
  );
  await audit(ctx.user.id, chapter, "document_requirement.save", id, name);
  revalidatePath(`/admin/${chapter}/documents`);
  revalidatePath(`/register/${chapter}/student`);
  return { message: "Document requirement saved." };
}

export async function deleteDocumentRequirementAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to manage document requirements." };
  const id = str(fd, "id");
  const requirement = await first<{ id: string }>("SELECT id FROM document_requirements WHERE id = ? AND chapter_slug = ?", id, chapter);
  if (!requirement) return { error: "Document requirement not found." };
  await purgeDocumentObjects({ requirementId: id });
  await run("UPDATE document_requirements SET active = 0, updated_at = unixepoch() WHERE id = ? AND chapter_slug = ?", id, chapter);
  revalidatePath(`/admin/${chapter}/documents`);
  revalidatePath(`/register/${chapter}/student`);
  return { message: "Requirement hidden from registration." };
}

const MAX_MASTER_BYTES = 50 * 1024 * 1024;
const MASTER_EXTENSIONS = new Set(["pptx", "ppt", "pdf"]);

async function masterCategories(chapter: string): Promise<string[]> {
  const chapterRow = await getChapter(chapter);
  const rows = await all<{ category: string }>("SELECT DISTINCT COALESCE(focus_other, focus, '') AS category FROM projects WHERE chapter_slug = ? AND category IS NOT NULL AND category != '' ORDER BY category", chapter);
  return Array.from(new Set([...(chapterRow?.categories ?? []), ...rows.map((row) => row.category).filter(Boolean)]));
}

async function approvedFinalistSources(chapter: string, category: string): Promise<string[]> {
  const rows = await all<{ project_id: string }>(
    `SELECT DISTINCT p.id AS project_id FROM projects p
     JOIN registrations r ON r.project_id = p.id AND r.role = 'student' AND r.fair_selected = 1 AND r.status = 'approved'
     JOIN documents d ON d.registration_id = r.id AND d.status = 'accepted' AND d.source_url IS NOT NULL AND d.source_url != ''
     JOIN document_requirements dr ON dr.id = d.requirement_id AND dr.stage = 'finalist' AND dr.input_type = 'link'
     WHERE p.chapter_slug = ? AND COALESCE(p.focus_other, p.focus, '') = ? ORDER BY p.project_code, p.title`, chapter, category
  );
  return rows.map((row) => row.project_id);
}

export async function queueMasterPresentationsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to prepare master presentations." };
  const event = await getChapter(chapter);
  if (event?.eventDate && isDatePastInEastern(event.eventDate)) return { error: "The fair date has passed; master presentation preparation is closed." };
  const selected = str(fd, "category", 200);
  const available = await masterCategories(chapter);
  const categories = selected === "__ALL__" ? available : available.filter((category) => category === selected);
  if (!categories.length) return { error: "Choose a valid category." };
  let queued = 0;
  let preserved = 0;
  for (const category of categories) {
    const projectIds = await approvedFinalistSources(chapter, category);
    const existing = await first<{ id: string; status: string }>("SELECT id, status FROM master_presentations WHERE chapter_slug = ? AND category = ?", chapter, category);
    if (existing?.status === "uploaded") { preserved++; continue; }
    if (existing) {
      await run("UPDATE master_presentations SET source_project_ids = ?, source_count = ?, status = 'queued', updated_at = CURRENT_TIMESTAMP WHERE id = ?", JSON.stringify(projectIds), projectIds.length, existing.id);
    } else {
      await run("INSERT INTO master_presentations (id, chapter_slug, category, source_project_ids, source_count, created_by) VALUES (?, ?, ?, ?, ?, ?)", newId(), chapter, category, JSON.stringify(projectIds), projectIds.length, ctx.user.id);
    }
    queued++;
  }
  await audit(ctx.user.id, chapter, "master_presentations.queue", null, `${queued} categories queued; ${preserved} uploaded decks preserved`);
  revalidatePath(`/admin/${chapter}/documents`);
  return { message: `${queued} category job${queued === 1 ? "" : "s"} queued. The Google Slides combiner is still work in progress; no deck was generated automatically.${preserved ? ` ${preserved} uploaded deck${preserved === 1 ? " was" : "s were"} preserved.` : ""}`, ok: Date.now() };
}

export async function uploadMasterPresentationAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to upload master presentations." };
  const id = str(fd, "masterId");
  const master = await first<{ id: string; category: string; uploaded_r2_key: string | null }>("SELECT id, category, uploaded_r2_key FROM master_presentations WHERE id = ? AND chapter_slug = ?", id, chapter);
  if (!master) return { error: "Master presentation job not found." };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose the corrected presentation file first." };
  if (file.size > MAX_MASTER_BYTES) return { error: `The corrected file must be ${formatBytes(MAX_MASTER_BYTES)} or smaller.` };
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  if (!MASTER_EXTENSIONS.has(extension)) return { error: "Upload a .pptx, .ppt, or .pdf master presentation." };
  const key = `master-presentations/${chapter}/${id}/${newId()}-${safeDocumentName(file.name)}`;
  await env().UPLOADS.put(key, file.stream(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
  await run("UPDATE master_presentations SET status = 'uploaded', uploaded_r2_key = ?, uploaded_original_name = ?, uploaded_content_type = ?, uploaded_size_bytes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", key, file.name.slice(0, 255), file.type || "application/octet-stream", file.size, id, chapter);
  if (master.uploaded_r2_key) await env().UPLOADS.delete(master.uploaded_r2_key).catch(() => undefined);
  await audit(ctx.user.id, chapter, "master_presentations.upload", id, `${master.category} · ${file.name}`);
  revalidatePath(`/admin/${chapter}/documents`);
  return { message: `${master.category} master presentation uploaded for manual review.`, ok: Date.now() };
}
