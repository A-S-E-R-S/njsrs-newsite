import "server-only";
import { env, first, newId, run } from "@/lib/db";

const CANVA_API = "https://api.canva.com/rest/v1";
const CANVA_AUTHORIZE = "https://www.canva.com/api/oauth/authorize";
const CANVA_TOKEN = `${CANVA_API}/oauth/token`;
export const CANVA_SCOPES = "design:content:read design:content:write design:meta:read brandtemplate:meta:read brandtemplate:content:read asset:read asset:write";

type CanvaConfig = { CANVA_CLIENT_ID?: string; CANVA_CLIENT_SECRET?: string; CANVA_TOKEN_ENCRYPTION_KEY?: string; APP_URL?: string };
const config = () => env() as CloudflareEnv & CanvaConfig;
const b64 = (bytes: Uint8Array) => { let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte); return btoa(binary); };
const unb64 = (value: string) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
const b64url = (bytes: Uint8Array) => b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function randomString(length = 32): string { const bytes = new Uint8Array(length); crypto.getRandomValues(bytes); return b64url(bytes); }
async function sha256(value: string): Promise<Uint8Array> { return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))); }
async function cryptoKey() { const secret = config().CANVA_TOKEN_ENCRYPTION_KEY; if (!secret) throw new Error("CANVA_TOKEN_ENCRYPTION_KEY is not configured."); return crypto.subtle.importKey("raw", await sha256(secret) as unknown as BufferSource, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]); }

export async function encryptCanvaToken(value: string): Promise<string> { const iv = new Uint8Array(12); crypto.getRandomValues(iv); const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cryptoKey(), new TextEncoder().encode(value))); return `${b64(iv)}.${b64(encrypted)}`; }
export async function decryptCanvaToken(value: string): Promise<string> { const [iv, data] = value.split("."); const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await cryptoKey(), unb64(data)); return new TextDecoder().decode(decrypted); }

export function getCanvaAuthorizeUrl(chapter: string, state: string, challenge: string): string {
  const base = (config().APP_URL || "https://njsrs.org").replace(/\/$/, "");
  const query = new URLSearchParams({ code_challenge: challenge, code_challenge_method: "S256", scope: CANVA_SCOPES, response_type: "code", client_id: config().CANVA_CLIENT_ID || "", state, redirect_uri: `${base}/api/admin/${chapter}/canva/callback` });
  return `${CANVA_AUTHORIZE}?${query}`;
}

export async function createCanvaOAuthState(chapter: string, userId: string): Promise<{ state: string; verifier: string; challenge: string }> {
  const state = randomString(); const verifier = randomString(48); const challenge = b64url(await sha256(verifier));
  await run("INSERT INTO canva_oauth_states (state, chapter_slug, user_id, code_verifier, expires_at) VALUES (?, ?, ?, ?, ?)", state, chapter, userId, verifier, Math.floor(Date.now() / 1000) + 600);
  return { state, verifier, challenge };
}

async function tokenRequest(fields: Record<string, string>): Promise<Record<string, unknown>> {
  const c = config(); if (!c.CANVA_CLIENT_ID || !c.CANVA_CLIENT_SECRET) throw new Error("CANVA_CLIENT_ID and CANVA_CLIENT_SECRET are not configured.");
  const basic = btoa(`${c.CANVA_CLIENT_ID}:${c.CANVA_CLIENT_SECRET}`);
  const response = await fetch(CANVA_TOKEN, { method: "POST", headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fields) });
  const data = await response.json() as Record<string, unknown>; if (!response.ok) throw new Error(String(data.error_description || data.error || "Canva token request failed")); return data;
}

export async function finishCanvaOAuth(chapter: string, state: string, code: string): Promise<void> {
  const row = await first<{ state: string; user_id: string; code_verifier: string; expires_at: number }>("SELECT * FROM canva_oauth_states WHERE state = ? AND chapter_slug = ?", state, chapter);
  if (!row || row.expires_at < Math.floor(Date.now() / 1000)) throw new Error("Canva authorization expired. Start again.");
  const data = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: row.code_verifier, redirect_uri: `${(config().APP_URL || "https://njsrs.org").replace(/\/$/, "")}/api/admin/${chapter}/canva/callback` });
  await run(`INSERT INTO canva_connections (id, chapter_slug, access_token_ciphertext, refresh_token_ciphertext, access_expires_at, scopes, connected_by)
    VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(chapter_slug) DO UPDATE SET access_token_ciphertext = excluded.access_token_ciphertext,
    refresh_token_ciphertext = excluded.refresh_token_ciphertext, access_expires_at = excluded.access_expires_at, scopes = excluded.scopes,
    connected_by = excluded.connected_by, updated_at = CURRENT_TIMESTAMP`, newId(), chapter, await encryptCanvaToken(String(data.access_token)), await encryptCanvaToken(String(data.refresh_token)), Math.floor(Date.now() / 1000) + Number(data.expires_in || 14400), String(data.scope || ""), row.user_id);
  await run("DELETE FROM canva_oauth_states WHERE state = ?", state);
}

export async function disconnectCanva(chapter: string): Promise<void> { await run("DELETE FROM canva_connections WHERE chapter_slug = ?", chapter); }
export async function canvaConnection(chapter: string) { return first<{ id: string; scopes: string; access_expires_at: number; canva_user_id: string | null }>("SELECT id, scopes, access_expires_at, canva_user_id FROM canva_connections WHERE chapter_slug = ?", chapter); }

async function accessToken(chapter: string): Promise<string> {
  const connection = await first<{ access_token_ciphertext: string; refresh_token_ciphertext: string; access_expires_at: number }>("SELECT access_token_ciphertext, refresh_token_ciphertext, access_expires_at FROM canva_connections WHERE chapter_slug = ?", chapter);
  if (!connection) throw new Error("Connect Canva before using certificate generation.");
  if (connection.access_expires_at > Math.floor(Date.now() / 1000) + 60) return decryptCanvaToken(connection.access_token_ciphertext);
  const data = await tokenRequest({ grant_type: "refresh_token", refresh_token: await decryptCanvaToken(connection.refresh_token_ciphertext) });
  await run("UPDATE canva_connections SET access_token_ciphertext = ?, refresh_token_ciphertext = ?, access_expires_at = ?, updated_at = CURRENT_TIMESTAMP WHERE chapter_slug = ?", await encryptCanvaToken(String(data.access_token)), await encryptCanvaToken(String(data.refresh_token || await decryptCanvaToken(connection.refresh_token_ciphertext))), Math.floor(Date.now() / 1000) + Number(data.expires_in || 14400), chapter);
  return String(data.access_token);
}

export async function canvaRequest<T>(chapter: string, path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken(chapter); const headers = new Headers(init.headers); headers.set("Authorization", `Bearer ${token}`); headers.set("Content-Type", "application/json");
  const response = await fetch(`${CANVA_API}${path}`, { ...init, headers }); const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error(String(data.message || data.error || `Canva API returned ${response.status}`)); return data as T;
}

export async function datasetForTemplate(chapter: string, kind: string, id: string): Promise<Record<string, unknown>> {
  return canvaRequest<Record<string, unknown>>(chapter, kind === "design" ? `/designs/${encodeURIComponent(id)}/dataset` : `/brand-templates/${encodeURIComponent(id)}/dataset`);
}
