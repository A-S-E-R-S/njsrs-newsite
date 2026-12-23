import { adminForChapter } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { first } from "@/lib/db";
import { getVolunteerForUser } from "@/lib/volunteers";
import { createStudentIdZip, listStudentIds, renderStudentIdsPrintPage, type StudentIdTemplate } from "@/lib/student-ids";

export async function GET(request: Request, { params }: { params: Promise<{ chapter: string }> }) {
  const { chapter } = await params;
  const user = await getCurrentUser();
  const admin = user ? await adminForChapter(chapter) : null;
  const volunteer = user ? await getVolunteerForUser(user.id, chapter) : null;
  if (!admin && !volunteer) return new Response("Not found", { status: 404 });
  const settings = await first<StudentIdTemplate & { name: string }>("SELECT name, student_id_title AS title, student_id_subtitle AS subtitle, student_id_footer AS footer, student_id_logo_url AS logoUrl FROM chapters WHERE slug = ?", chapter);
  if (!settings) return new Response("Not found", { status: 404 });
  const records = await listStudentIds(chapter);
  if (new URL(request.url).searchParams.get("download") === "zip") {
    const zip = createStudentIdZip(records, settings, settings.name);
    return new Response(zip.buffer as unknown as ArrayBuffer, { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${chapter}-event-ids.zip"`, "Cache-Control": "private, no-store" } });
  }
  return new Response(renderStudentIdsPrintPage(records, settings, settings.name), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}
