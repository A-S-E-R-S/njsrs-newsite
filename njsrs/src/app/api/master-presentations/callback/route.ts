import { revalidatePath } from "next/cache";
import { audit, first, run } from "@/lib/db";
import { verifyMasterPayload } from "@/lib/master-presentations";

const statuses = new Set(["queued", "running", "ready", "failed", "uploaded"]);

export async function POST(request: Request) {
  const body = await request.text();
  if (!(await verifyMasterPayload(body, request.headers.get("x-njsrs-signature")))) return new Response("Unauthorized", { status: 401 });
  let payload: { jobId?: string; status?: string; progress?: number; message?: string; error?: string; presentationUrl?: string; providerJobId?: string; timestamp?: number };
  try { payload = JSON.parse(body); } catch { return new Response("Invalid JSON", { status: 400 }); }
  if (!payload.jobId || !payload.status || !statuses.has(payload.status)) return new Response("Invalid callback", { status: 400 });
  if (!payload.timestamp || Math.abs(Date.now() - payload.timestamp) > 15 * 60 * 1000) return new Response("Expired callback", { status: 401 });
  const job = await first<{ id: string; chapter_slug: string; status: string }>("SELECT id, chapter_slug, status FROM master_presentations WHERE id = ?", payload.jobId);
  if (!job) return new Response("Job not found", { status: 404 });
  if (job.status === "uploaded" && payload.status !== "uploaded") return Response.json({ ok: true, ignored: true });
  const progress = Math.max(0, Math.min(100, Number(payload.progress ?? (payload.status === "ready" ? 100 : 0)) || 0));
  await run(
    `UPDATE master_presentations SET status = ?, progress = ?, progress_message = ?, error_message = ?,
       google_presentation_url = COALESCE(?, google_presentation_url), provider_job_id = COALESCE(?, provider_job_id),
       last_callback_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    payload.status, progress, String(payload.message ?? "").slice(0, 1000), String(payload.error ?? "").slice(0, 4000),
    payload.presentationUrl ?? null, payload.providerJobId ?? null, payload.jobId
  );
  await audit(null, job.chapter_slug, "master_presentations.callback", payload.jobId, `${payload.status} ${progress}%`);
  revalidatePath(`/admin/${job.chapter_slug}/documents`);
  return Response.json({ ok: true });
}
