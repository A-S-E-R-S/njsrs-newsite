import "server-only";
import { all, first } from "@/lib/db";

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
};

export async function hashSignatureToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function newSignatureToken(): string {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
}

export async function listSignatureRequests(registrationId: string, purpose?: SignatureRequest["purpose"]): Promise<SignatureRequest[]> {
  const filter = purpose ? " AND purpose = ?" : "";
  return all<SignatureRequest>(
    `SELECT id, purpose, signer_role, signer_name, signer_email, status, signature_text, signed_at, expires_at
     FROM signature_requests WHERE registration_id = ?${filter} ORDER BY purpose, signer_role`,
    ...(purpose ? [registrationId, purpose] : [registrationId])
  );
}

export async function getSignatureRequestByToken(token: string): Promise<(SignatureRequest & { registration_id: string; chapter_slug: string }) | null> {
  return first<SignatureRequest & { registration_id: string; chapter_slug: string }>(
    `SELECT id, registration_id, chapter_slug, purpose, signer_role, signer_name, signer_email, status, signature_text, signed_at, expires_at
     FROM signature_requests WHERE token_hash = ?`, await hashSignatureToken(token)
  );
}
