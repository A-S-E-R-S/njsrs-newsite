import { adminForChapter } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { env, all } from "@/lib/db";
import { createZip } from "@/lib/zip";

export async function GET(request: Request, { params }: { params: Promise<{ chapter: string; batchId: string }> }) {
  const { chapter, batchId } = await params; const user = await getCurrentUser(); const ctx = user ? await adminForChapter(chapter) : null; if (!ctx) return new Response("Not found", { status: 404 });
  const jobs = await all<{ r2_key: string; file_name: string }>("SELECT r2_key, file_name FROM canva_certificate_jobs WHERE batch_id = ? AND chapter_slug = ? AND status = 'ready' AND r2_key IS NOT NULL ORDER BY order_index", batchId, chapter);
  const files: { name: string; data: Uint8Array }[] = []; for (const job of jobs) { const object = await env().UPLOADS.get(job.r2_key); if (object) files.push({ name: job.file_name, data: new Uint8Array(await object.arrayBuffer()) }); }
  if (!files.length) return new Response("No completed certificates", { status: 404 });
  const zip = createZip(files); return new Response(zip.buffer as unknown as ArrayBuffer, { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${chapter}-certificates-${batchId}.zip"`, "Cache-Control": "private, no-store" } });
}
