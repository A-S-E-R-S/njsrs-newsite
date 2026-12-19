import { canManageChapter, getAdminScope, getCurrentUser } from "@/lib/auth";
import { first, env } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const artifact = await first<{ r2_key: string; chapter_slug: string; user_id: string }>(
    `SELECT a.r2_key, a.chapter_slug, r.user_id
     FROM signature_artifacts a JOIN registrations r ON r.id = a.registration_id
     WHERE a.id = ?`,
    id
  );
  if (!artifact) return new Response("Not found", { status: 404 });
  const scope = await getAdminScope(user);
  if (artifact.user_id !== user.id && !canManageChapter(scope, artifact.chapter_slug)) return new Response("Forbidden", { status: 403 });
  const object = await env().UPLOADS.get(artifact.r2_key);
  if (!object) return new Response("Not found", { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Content-Disposition": `attachment; filename="njsrs-signature-${id}.svg"`,
      "Cache-Control": "private, no-store",
    },
  });
}
