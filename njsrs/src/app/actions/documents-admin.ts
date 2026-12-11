"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { audit, first, newId, run } from "@/lib/db";
import { purgeDocumentObjects } from "@/lib/documents";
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
