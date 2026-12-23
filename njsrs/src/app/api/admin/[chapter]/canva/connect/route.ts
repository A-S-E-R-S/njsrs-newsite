import { redirect } from "next/navigation";
import { adminForChapter } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { createCanvaOAuthState, getCanvaAuthorizeUrl } from "@/lib/canva";

export async function GET(_request: Request, { params }: { params: Promise<{ chapter: string }> }) {
  const { chapter } = await params; const user = await getCurrentUser(); const ctx = user ? await adminForChapter(chapter) : null;
  if (!ctx || !user) return new Response("Not found", { status: 404 });
  const { state, challenge } = await createCanvaOAuthState(chapter, user.id);
  redirect(getCanvaAuthorizeUrl(chapter, state, challenge));
}
