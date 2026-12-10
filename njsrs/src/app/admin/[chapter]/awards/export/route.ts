import { adminForChapter } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { listJudgingRounds, listRoundResults } from "@/lib/judging";
import { listSpecialAwards } from "@/lib/awards";

function csv(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export async function GET(request: Request, { params }: { params: Promise<{ chapter: string }> }) {
  const user = await getCurrentUser();
  const { chapter } = await params;
  const ctx = user ? await adminForChapter(chapter) : null;
  if (!ctx) return new Response("Not found", { status: 404 });
  const kind = new URL(request.url).searchParams.get("kind") ?? "all";
  const lines = [["award_type", "award_name", "project", "score", "judges", "notes"]];
  if (kind === "all" || kind === "special") {
    const awards = await listSpecialAwards(chapter);
    for (const award of awards) lines.push(["special", award.name, "", "", "", award.description]);
  }
  if (kind !== "special") {
    const rounds = await listJudgingRounds(chapter);
    for (const round of rounds.filter((round) => kind === "all" || round.format === kind || (kind === "final" && round.format === "final"))) {
      const results = await listRoundResults(chapter, round.id);
      for (const result of results) lines.push([round.format, `${round.name}${result.tied ? " (tie review)" : ""}`, `${result.projectCode ?? ""} ${result.projectTitle}`, result.robustMean?.toFixed(2) ?? "pending", `${result.submittedCount}/${result.judgeCount}`, result.rankMedian ? `Median rank ${result.rankMedian}` : ""]);
    }
  }
  // Future Google Apps Script/PDF hook: this CSV is the stable export contract.
  // A later integration can send these rows to a Google Apps Script Web App that
  // fills Canva-compatible templates or creates a PDF per award, without putting
  // Google credentials or Canva tokens in this Worker.
  const body = lines.map((line) => line.map(csv).join(",")).join("\n");
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="njsrs-awards-${kind}.csv"` } });
}
