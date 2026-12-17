import { adminForChapter } from "@/lib/admin";
import { env, first } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const master = await first<{ chapter_slug: string; uploaded_r2_key: string | null; uploaded_original_name: string | null }>("SELECT chapter_slug, uploaded_r2_key, uploaded_original_name FROM master_presentations WHERE id = ?", id);
  if (!master?.uploaded_r2_key) return new Response("Not found", { status: 404 });
  if (!(await adminForChapter(master.chapter_slug))) return new Response("Not found", { status: 404 });
  const object = await env().UPLOADS.get(master.uploaded_r2_key);
  if (!object) return new Response("File not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Content-Disposition", `attachment; filename="${(master.uploaded_original_name ?? "master-presentation").replace(/["\\]/g, "_")}"`);
  headers.set("Cache-Control", "private, no-store");
  return new Response(object.body, { headers });
}
