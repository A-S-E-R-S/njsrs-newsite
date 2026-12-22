import "server-only";
import { all, env, first, newId, run } from "@/lib/db";

export type SignatureRequest = {
  id: string;
  purpose: "soa" | "photo_release";
  signer_role: "parent" | "teacher" | "mentor";
  signer_name: string;
  signer_email: string;
  status: "pending" | "signed" | "declined" | "expired";
  signature_text: string | null;
  signed_at: string | null;
  expires_at: string;
  photo_opt_out?: number;
  email_sent_at?: string | null;
  email_error?: string | null;
};

export const TECHNICAL_ASSURANCE_TEXT = "I certify, to the best of my knowledge, that this project represents the student's work and that the work was conducted safely and ethically. Any required IRB, IACUC, biosafety, or other institutional approvals were obtained or the project did not require them.";

export async function hashSignatureToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const hashSignatureData = hashSignatureToken;

export async function saveSignatureArtifact({ registrationId, chapterSlug, purpose, signerRole, signatureText, svg }: { registrationId: string; chapterSlug: string; purpose: "soa" | "photo_release"; signerRole: "student" | "parent" | "teacher" | "mentor"; signatureText: string; svg: string }): Promise<{ id: string; sha256: string; signedAt: string }> {
  if (!svg.startsWith("<svg") || svg.length > 500_000) throw new Error("Invalid signature artifact");
  const id = newId();
  const key = `signatures/${chapterSlug}/${registrationId}/${id}.svg`;
  const sha256 = await hashSignatureData(svg);
  await env().UPLOADS.put(key, new TextEncoder().encode(svg), { httpMetadata: { contentType: "image/svg+xml" } });
  try {
    await run("INSERT INTO signature_artifacts (id, registration_id, chapter_slug, purpose, signer_role, signature_text, r2_key, sha256) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, registrationId, chapterSlug, purpose, signerRole, signatureText, key, sha256);
    // Keep the current signature and one prior signature for this signer and
    // form. This preserves an audit comparison without allowing repeated
    // corrections to grow R2 indefinitely.
    const older = await all<{ id: string; r2_key: string }>(
      `SELECT id, r2_key FROM signature_artifacts
       WHERE registration_id = ? AND purpose = ? AND signer_role = ?
       ORDER BY signed_at DESC, created_at DESC`, registrationId, purpose, signerRole
    );
    for (const artifact of older.slice(2)) {
      await env().UPLOADS.delete(artifact.r2_key).catch(() => undefined);
      await run("DELETE FROM signature_artifacts WHERE id = ?", artifact.id);
    }
  } catch (error) {
    await env().UPLOADS.delete(key).catch(() => undefined);
    throw error;
  }
  return { id, sha256, signedAt: new Date().toISOString() };
}

export async function listSignatureArtifacts(registrationId: string): Promise<{ id: string; purpose: "soa" | "photo_release"; signer_role: "student" | "parent" | "teacher" | "mentor"; signature_text: string; sha256: string; signed_at: string }[]> {
  return all(`SELECT id, purpose, signer_role, signature_text, sha256, signed_at FROM signature_artifacts WHERE registration_id = ? ORDER BY signed_at DESC`, registrationId);
}

export async function listSignatureArtifactsForRegistrations(registrationIds: string[]) {
  if (!registrationIds.length) return [] as Array<Awaited<ReturnType<typeof listSignatureArtifacts>>[number] & { registration_id: string }>;
  const placeholders = registrationIds.map(() => "?").join(",");
  return all<Awaited<ReturnType<typeof listSignatureArtifacts>>[number] & { registration_id: string }>(
    `SELECT id, registration_id, purpose, signer_role, signature_text, sha256, signed_at FROM signature_artifacts WHERE registration_id IN (${placeholders}) ORDER BY signed_at DESC`,
    ...registrationIds
  );
}

export async function purgeSignatureObjects(registrationId: string): Promise<void> {
  const rows = await all<{ id: string; r2_key: string }>("SELECT id, r2_key FROM signature_artifacts WHERE registration_id = ?", registrationId).catch(() => []);
  for (const row of rows) await env().UPLOADS.delete(row.r2_key).catch(() => undefined);
}

export function newSignatureToken(): string {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
}

export async function listSignatureRequests(registrationId: string, purpose?: SignatureRequest["purpose"]): Promise<SignatureRequest[]> {
  const filter = purpose ? " AND purpose = ?" : "";
  return all<SignatureRequest>(
    `SELECT id, purpose, signer_role, signer_name, signer_email, status, signature_text, signed_at, expires_at, email_sent_at, email_error
     FROM signature_requests WHERE registration_id = ?${filter} ORDER BY purpose, signer_role`,
    ...(purpose ? [registrationId, purpose] : [registrationId])
  );
}

export async function getSignatureRequestByToken(token: string): Promise<(SignatureRequest & { registration_id: string; chapter_slug: string }) | null> {
  return first<SignatureRequest & { registration_id: string; chapter_slug: string }>(
    `SELECT sr.id, sr.registration_id, sr.chapter_slug, sr.purpose, sr.signer_role, sr.signer_name, sr.signer_email, sr.status, sr.signature_text, sr.signed_at, sr.expires_at, COALESCE(sr.photo_opt_out, r.photo_release_opt_out_requested, 0) AS photo_opt_out
     FROM signature_requests sr JOIN registrations r ON r.id = sr.registration_id WHERE sr.token_hash = ?`, await hashSignatureToken(token)
  );
}
