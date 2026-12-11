import "server-only";
import { all, env, first, run } from "@/lib/db";

export type DocumentRequirement = {
  id: string;
  chapter_slug: string;
  role: "student" | "sra" | "judge";
  name: string;
  description: string;
  kind: "presentation" | "soa" | "irb" | "other";
  required: number;
  deadline: string | null;
  allowed_extensions: string;
  max_bytes: number;
  active: number;
  sort_order: number;
  stage: "registration" | "finalist";
  input_type: "file" | "link";
  max_files: number;
  total_max_bytes: number;
  condition_key: string;
};

export type DocumentRow = {
  id: string;
  requirement_id: string;
  original_name: string;
  content_type: string;
  size_bytes: number;
  status: string;
  review_notes: string;
  created_at: string;
  source_url?: string | null;
  student_comment?: string;
};

export async function listDocumentRequirements(chapterSlug: string, role: DocumentRequirement["role"], stage: DocumentRequirement["stage"] | "all" = "registration"): Promise<DocumentRequirement[]> {
  try {
    return await all<DocumentRequirement>(
      `SELECT * FROM document_requirements WHERE chapter_slug = ? AND role = ? AND active = 1 AND (? = 'all' OR stage = ?)
       ORDER BY stage, sort_order, name`, chapterSlug, role, stage, stage
    );
  } catch {
    // Keeps the public registration page usable while an older deployment is migrating.
    return [];
  }
}

export async function listUserDocuments(userId: string, chapterSlug: string): Promise<DocumentRow[]> {
  try {
    return await all<DocumentRow>(
      `SELECT id, requirement_id, original_name, content_type, size_bytes, status, review_notes, created_at, source_url, student_comment
       FROM documents WHERE user_id = ? AND chapter_slug = ? AND status != 'superseded'
       ORDER BY created_at DESC`, userId, chapterSlug
    );
  } catch {
    return [];
  }
}

export function documentStatus(document: Pick<DocumentRow, "status" | "student_comment">): string {
  if (document.student_comment && document.status === "submitted") return "Resubmitted";
  return ({ submitted: "Submitted", under_review: "Under review", needs_revision: "Needs changes", accepted: "Accepted", rejected: "Rejected" } as Record<string, string>)[document.status] ?? document.status;
}

export async function documentStatusForRegistrations(registrationIds: string[]): Promise<Record<string, { required: number; submitted: number; accepted: number }>> {
  if (!registrationIds.length) return {};
  try {
    const placeholders = registrationIds.map(() => "?").join(",");
    const rows = await all<{ registration_id: string; required: number; submitted: number; accepted: number }>(
      `SELECT r.id AS registration_id,
         COALESCE(SUM(CASE WHEN dr.required = 1 THEN 1 ELSE 0 END), 0) AS required,
         COUNT(DISTINCT CASE WHEN dr.required = 1 AND d.id IS NOT NULL THEN dr.id END) AS submitted,
         COUNT(DISTINCT CASE WHEN dr.required = 1 AND d.status = 'accepted' THEN dr.id END) AS accepted
       FROM registrations r LEFT JOIN document_requirements dr ON dr.chapter_slug = r.chapter_slug AND dr.role = 'student' AND dr.active = 1 AND (dr.stage = 'registration' OR (dr.stage = 'finalist' AND r.fair_selected = 1))
       LEFT JOIN documents d ON d.registration_id = r.id AND d.requirement_id = dr.id AND d.status != 'superseded'
       WHERE r.id IN (${placeholders}) GROUP BY r.id`, ...registrationIds
    );
    return Object.fromEntries(rows.map((row) => [row.registration_id, row]));
  } catch {
    return {};
  }
}

export async function documentProgressForRegistrations(registrationIds: string[]): Promise<Record<string, { name: string; required: number; status: string | null }[]>> {
  if (!registrationIds.length) return {};
  try {
    const placeholders = registrationIds.map(() => "?").join(",");
    const rows = await all<{ registration_id: string; name: string; required: number; status: string | null }>(
      `SELECT r.id AS registration_id, dr.name, dr.required, d.status
       FROM registrations r JOIN document_requirements dr ON dr.chapter_slug = r.chapter_slug AND dr.role = 'student' AND dr.active = 1 AND (dr.stage = 'registration' OR (dr.stage = 'finalist' AND r.fair_selected = 1))
       LEFT JOIN documents d ON d.registration_id = r.id AND d.requirement_id = dr.id AND d.status != 'superseded'
       WHERE r.id IN (${placeholders}) ORDER BY dr.sort_order, dr.name`, ...registrationIds
    );
    return rows.reduce<Record<string, { name: string; required: number; status: string | null }[]>>((result, row) => {
      (result[row.registration_id] ??= []).push(row);
      return result;
    }, {});
  } catch {
    return {};
  }
}

export async function getDocument(id: string): Promise<(DocumentRow & { r2_key: string; user_id: string; chapter_slug: string }) | null> {
  try {
    return await first<DocumentRow & { r2_key: string; user_id: string; chapter_slug: string }>(
      "SELECT id, requirement_id, original_name, content_type, size_bytes, status, review_notes, created_at, r2_key, user_id, chapter_slug FROM documents WHERE id = ?",
      id
    );
  } catch {
    return null;
  }
}

/** Delete stored bytes while retaining document metadata for audit/history. */
export async function purgeDocumentObjects(where: { registrationId?: string; requirementId?: string }): Promise<number> {
  const clauses = ["storage_deleted_at IS NULL", "r2_key IS NOT NULL", "r2_key != ''"];
  const params: unknown[] = [];
  if (where.registrationId) { clauses.push("registration_id = ?"); params.push(where.registrationId); }
  if (where.requirementId) { clauses.push("requirement_id = ?"); params.push(where.requirementId); }
  if (params.length === 0) return 0;
  const rows = await all<{ id: string; r2_key: string }>(`SELECT id, r2_key FROM documents WHERE ${clauses.join(" AND ")}`, ...params);
  let deleted = 0;
  for (const row of rows) {
    try { await env().UPLOADS.delete(row.r2_key); await run("UPDATE documents SET storage_deleted_at = CURRENT_TIMESTAMP WHERE id = ?", row.id); deleted++; } catch (error) { console.warn("R2 cleanup failed", row.r2_key, error); }
  }
  return deleted;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

export function safeDocumentName(name: string): string {
  return name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "upload";
}
