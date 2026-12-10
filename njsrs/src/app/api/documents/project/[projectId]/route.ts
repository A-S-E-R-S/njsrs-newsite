import { getCurrentUser } from "@/lib/auth";
import { env, first } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser();
  const { projectId } = await params;
  if (!user) return new Response("Not found", { status: 404 });
  const document = await first<{ r2_key: string; original_name: string; content_type: string }>(
    `SELECT d.r2_key, d.original_name, d.content_type FROM documents d
     JOIN registrations sr ON sr.id = d.registration_id AND sr.role = 'student'
     WHERE sr.project_id = ? AND d.status IN ('submitted','under_review','accepted')
       AND EXISTS (SELECT 1 FROM judge_assignments ja JOIN registrations jr ON jr.id = ja.judge_registration_id
                   WHERE ja.project_id = ? AND jr.user_id = ? AND jr.role = 'judge' AND jr.status = 'approved')
     ORDER BY d.created_at DESC LIMIT 1`, projectId, projectId, user.id
  );
  if (!document) return new Response("Not found", { status: 404 });
  const object = await env().UPLOADS.get(document.r2_key);
  if (!object) return new Response("File not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Content-Disposition", `attachment; filename="${document.original_name.replace(/["\\]/g, "_")}"`);
  headers.set("Cache-Control", "private, no-store");
  return new Response(object.body, { headers });
}
