import { redirect } from "next/navigation";
import { finishCanvaOAuth } from "@/lib/canva";

export async function GET(request: Request, { params }: { params: Promise<{ chapter: string }> }) {
  const { chapter } = await params; const url = new URL(request.url); const code = url.searchParams.get("code"); const state = url.searchParams.get("state");
  if (url.searchParams.get("error") || !code || !state) redirect(`/admin/${chapter}/awards?canva=error`);
  try { await finishCanvaOAuth(chapter, state, code); redirect(`/admin/${chapter}/awards?canva=connected`); } catch { redirect(`/admin/${chapter}/awards?canva=error`); }
}
