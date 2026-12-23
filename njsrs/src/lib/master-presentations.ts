import "server-only";
import { all, env, first } from "@/lib/db";

export type MasterDeckType = "category" | "final";
export type MasterJobStatus = "queued" | "running" | "ready" | "failed" | "uploaded";

export type MasterPresentationJob = {
  id: string;
  chapter_slug: string;
  deck_type: MasterDeckType;
  category: string;
  status: MasterJobStatus;
  source_project_ids: string;
  source_count: number;
  source_fingerprint: string;
  progress: number;
  progress_message: string;
  error_message: string;
  provider_job_id: string | null;
  google_presentation_url: string | null;
  corrected_source_url: string | null;
  updated_at: string;
  last_callback_at: string | null;
};

export type MasterSource = { projectId: string; projectCode: string | null; projectTitle: string; category: string; sourceUrl: string };

function integrationSecret(): string {
  return (env() as CloudflareEnv & { MASTER_PRESENTATION_SECRET?: string }).MASTER_PRESENTATION_SECRET ?? "";
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export async function signMasterPayload(payload: string): Promise<string> {
  const secret = integrationSecret();
  if (!secret) throw new Error("MASTER_PRESENTATION_SECRET is not configured.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return bytesToBase64(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload))));
}

export async function verifyMasterPayload(payload: string, signature: string | null): Promise<boolean> {
  const secret = integrationSecret();
  if (!secret || !signature) return false;
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    return crypto.subtle.verify("HMAC", key, base64ToBytes(signature) as unknown as BufferSource, new TextEncoder().encode(payload));
  } catch {
    return false;
  }
}

export async function verifyMasterBearer(value: string | null): Promise<boolean> {
  const secret = integrationSecret();
  if (!secret || !value || !value.startsWith("Bearer ")) return false;
  const supplied = value.slice(7);
  const actual = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  const candidate = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(supplied));
  const a = new Uint8Array(actual);
  const b = new Uint8Array(candidate);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export async function getMasterJob(id: string): Promise<MasterPresentationJob | null> {
  return first<MasterPresentationJob>("SELECT * FROM master_presentations WHERE id = ?", id);
}

export async function getMasterSources(job: MasterPresentationJob): Promise<MasterSource[]> {
  const ids = JSON.parse(job.source_project_ids || "[]") as string[];
  if (!ids.length) return [];
  const placeholders = ids.map(() => "?").join(",");
  const rows = await all<MasterSource>(
    `SELECT p.id AS projectId, p.project_code AS projectCode, p.title AS projectTitle,
            COALESCE(NULLIF(p.focus_other, ''), NULLIF(p.focus, ''), '') AS category,
            d.source_url AS sourceUrl
     FROM projects p
     JOIN registrations r ON r.project_id = p.id AND r.role = 'student' AND r.status = 'approved' AND r.fair_selected = 1
     JOIN documents d ON d.registration_id = r.id AND d.status = 'accepted' AND d.source_url IS NOT NULL AND d.source_url != ''
     JOIN document_requirements dr ON dr.id = d.requirement_id AND dr.stage = 'finalist' AND dr.input_type = 'link'
     WHERE p.id IN (${placeholders}) AND p.chapter_slug = ?
     GROUP BY p.id ORDER BY p.project_code, p.title`,
    ...ids,
    job.chapter_slug
  );
  return rows;
}
