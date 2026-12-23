import { getMasterJob, getMasterSources, verifyMasterBearer } from "@/lib/master-presentations";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyMasterBearer(request.headers.get("authorization")))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await params;
  const job = await getMasterJob(id);
  if (!job) return new Response("Not found", { status: 404 });

  const sources = await getMasterSources(job);
  return Response.json(
    {
      job: {
        id: job.id,
        chapter: job.chapter_slug,
        deckType: job.deck_type,
        category: job.category,
        status: job.status,
        sourceCount: sources.length,
      },
      sources,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
