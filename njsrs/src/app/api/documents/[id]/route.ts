import { canManageChapter, getAdminScope, getCurrentUser } from "@/lib/auth";
import { env, first } from "@/lib/db";
import { getDocument } from "@/lib/documents";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  const document = await getDocument(id);
  if (!user || !document) return new Response("Not found", { status: 404 });
  let authorized = document.user_id === user.id;
  if (!authorized) authorized = canManageChapter(await getAdminScope(user), document.chapter_slug);
  if (!authorized) {
    authorized = !!(await first<{ id: string }>(
      `SELECT sr.id FROM registrations sr
       JOIN registrations sra ON sra.school_id = sr.school_id AND sra.chapter_slug = sr.chapter_slug
       WHERE sr.id = ? AND sr.chapter_slug = ? AND sr.role = 'student'
         AND sra.user_id = ? AND sra.role = 'sra' AND sra.status = 'approved'`,
      document.registration_id,
      document.chapter_slug,
      user.id
    ));
  }
  if (!authorized) {
    const assignment = await first<{ id: string }>(`SELECT ja.id FROM judge_assignments ja JOIN registrations jr ON jr.id = ja.judge_registration_id JOIN judging_rounds j ON j.id = ja.round_id WHERE ja.project_id = (SELECT project_id FROM registrations WHERE id = ?) AND jr.user_id = ? AND jr.role = 'judge' AND jr.status = 'approved' AND j.active = 1`, document.registration_id, user.id);
    authorized = !!assignment;
  }
  if (!authorized) return new Response("Not found", { status: 404 });
  const object = await env().UPLOADS.get(document.r2_key);
  if (!object) return new Response("File not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  const filename = document.original_name.replace(/["\\]/g, "_");
  headers.set("Content-Disposition", `${new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="${filename}"`);
  headers.set("Cache-Control", "private, no-store");
  return new Response(object.body, { headers });
}
