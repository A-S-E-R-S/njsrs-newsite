import { getCurrentUser } from "@/lib/auth";
import { env } from "@/lib/db";
import { getDocument } from "@/lib/documents";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  const document = await getDocument(id);
  if (!user || !document || document.user_id !== user.id) return new Response("Not found", { status: 404 });
  const object = await env().UPLOADS.get(document.r2_key);
  if (!object) return new Response("File not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Content-Disposition", `attachment; filename="${document.original_name.replace(/["\\]/g, "_")}"`);
  headers.set("Cache-Control", "private, no-store");
  return new Response(object.body, { headers });
}
