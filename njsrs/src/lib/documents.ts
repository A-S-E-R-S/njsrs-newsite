import "server-only";
import { all, env, first, parseJSON, run } from "@/lib/db";
import { documentConditionApplies } from "@/lib/options";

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
    const rows = await all<{ registration_id: string; requirement_id: string; required: number; submitted: number; accepted: number; condition_key: string; methods: string }>(
      `SELECT r.id AS registration_id, dr.id AS requirement_id, dr.required, dr.condition_key, COALESCE(p.methods, '[]') AS methods,
         COUNT(DISTINCT CASE WHEN d.id IS NOT NULL THEN d.id END) AS submitted,
         COUNT(DISTINCT CASE WHEN d.status = 'accepted' THEN d.id END) AS accepted
       FROM registrations r LEFT JOIN projects p ON p.id = r.project_id
       LEFT JOIN document_requirements dr ON dr.chapter_slug = r.chapter_slug AND dr.role = 'student' AND dr.active = 1 AND (dr.stage = 'registration' OR (dr.stage = 'finalist' AND r.fair_selected = 1))
       LEFT JOIN documents d ON d.registration_id = r.id AND d.requirement_id = dr.id AND d.status != 'superseded'
       WHERE r.id IN (${placeholders}) GROUP BY r.id, dr.id`, ...registrationIds
    );
    const result: Record<string, { required: number; submitted: number; accepted: number }> = {};
    for (const row of rows) {
      if (!row.requirement_id || !documentConditionApplies(row.condition_key, parseJSON<string[]>(row.methods, []))) continue;
      const current = (result[row.registration_id] ??= { required: 0, submitted: 0, accepted: 0 });
      current.required += row.required ? 1 : 0;
      current.submitted += row.required && row.submitted ? 1 : 0;
      current.accepted += row.required && row.accepted ? 1 : 0;
    }
    return result;
  } catch {
    return {};
  }
}

export async function documentProgressForRegistrations(registrationIds: string[]): Promise<Record<string, { name: string; required: number; status: string | null; document_id: string | null; original_name: string | null; content_type: string | null }[]>> {
  if (!registrationIds.length) return {};
  try {
    const placeholders = registrationIds.map(() => "?").join(",");
    const rows = await all<{ registration_id: string; name: string; required: number; status: string | null; document_id: string | null; original_name: string | null; content_type: string | null; condition_key: string; methods: string }>(
      `SELECT r.id AS registration_id, dr.name, dr.required, d.id AS document_id, d.original_name, d.content_type, d.status, dr.condition_key, COALESCE(p.methods, '[]') AS methods
       FROM registrations r JOIN projects p ON p.id = r.project_id JOIN document_requirements dr ON dr.chapter_slug = r.chapter_slug AND dr.role = 'student' AND dr.active = 1 AND (dr.stage = 'registration' OR (dr.stage = 'finalist' AND r.fair_selected = 1))
       LEFT JOIN documents d ON d.registration_id = r.id AND d.requirement_id = dr.id AND d.status != 'superseded'
       WHERE r.id IN (${placeholders}) ORDER BY dr.sort_order, dr.name`, ...registrationIds
    );
    return rows.reduce<Record<string, { name: string; required: number; status: string | null; document_id: string | null; original_name: string | null; content_type: string | null }[]>>((result, row) => {
      if (!documentConditionApplies(row.condition_key, parseJSON<string[]>(row.methods, []))) return result;
      (result[row.registration_id] ??= []).push(row);
      return result;
    }, {});
  } catch {
    return {};
  }
}

export async function getDocument(id: string): Promise<(DocumentRow & { r2_key: string; user_id: string; chapter_slug: string; registration_id: string }) | null> {
  try {
    return await first<DocumentRow & { r2_key: string; user_id: string; chapter_slug: string; registration_id: string }>(
      "SELECT id, requirement_id, original_name, content_type, size_bytes, status, review_notes, created_at, r2_key, user_id, chapter_slug, registration_id FROM documents WHERE id = ?",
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

/** Remove a registration's document metadata and stored objects completely. */
export async function deleteDocumentRecords(registrationId: string): Promise<number> {
  await purgeDocumentObjects({ registrationId });
  const result = await run("DELETE FROM documents WHERE registration_id = ?", registrationId);
  return result.meta.changes;
}

export async function deleteDocumentRecord(documentId: string): Promise<boolean> {
  const row = await first<{ r2_key: string | null }>("SELECT r2_key FROM documents WHERE id = ?", documentId);
  if (!row) return false;
  if (row.r2_key) await env().UPLOADS.delete(row.r2_key).catch(() => undefined);
  const result = await run("DELETE FROM documents WHERE id = ?", documentId);
  return result.meta.changes > 0;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

export function safeDocumentName(name: string): string {
  return name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "upload";
}
