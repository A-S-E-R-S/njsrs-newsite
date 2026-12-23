"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { all, audit, env, first, newId, run } from "@/lib/db";
import { canvaRequest, datasetForTemplate, disconnectCanva } from "@/lib/canva";
import { type ActionState, str, text } from "@/lib/form";

async function admin(fd: FormData) { const chapter = str(fd, "chapter"); const ctx = chapter ? await adminForChapter(chapter) : null; return ctx ? { ctx, chapter } : null; }
function refresh(chapter: string) { revalidatePath(`/admin/${chapter}/awards`); revalidatePath(`/admin/${chapter}/day-of`); }

export async function disconnectCanvaAction(_prev: ActionState, fd: FormData): Promise<ActionState> { const loaded = await admin(fd); if (!loaded) return { error: "You don't have permission to manage Canva." }; await disconnectCanva(loaded.chapter); await audit(loaded.ctx.user.id, loaded.chapter, "canva.disconnect", loaded.chapter); refresh(loaded.chapter); return { message: "Canva was disconnected." }; }

export async function inspectCanvaTemplateAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const loaded = await admin(fd); if (!loaded) return { error: "You don't have permission to inspect Canva templates." };
  const template = await first<{ template_id: string; template_kind: string }>("SELECT template_id, template_kind FROM canva_template_settings WHERE chapter_slug = ? AND active = 1", loaded.chapter);
  if (!template?.template_id) return { error: "Save a Canva template ID first." };
  try {
    const dataset = await datasetForTemplate(loaded.chapter, template.template_kind, template.template_id);
    await run("UPDATE canva_template_settings SET dataset_json = ?, dataset_checked_at = CURRENT_TIMESTAMP, dataset_error = '' WHERE chapter_slug = ?", JSON.stringify(dataset).slice(0, 50000), loaded.chapter);
    await audit(loaded.ctx.user.id, loaded.chapter, "canva.template.inspect", template.template_id);
    refresh(loaded.chapter); return { message: "Canva template fields loaded.", ok: Date.now() };
  } catch (error) { await run("UPDATE canva_template_settings SET dataset_error = ?, dataset_checked_at = CURRENT_TIMESTAMP WHERE chapter_slug = ?", String(error instanceof Error ? error.message : error).slice(0, 2000), loaded.chapter); refresh(loaded.chapter); return { error: "Canva could not read the template fields. Check the connection, template ID, and permissions." }; }
}

type WinnerStudent = { winnerId: string; registrationId: string; studentName: string; schoolName: string; projectTitle: string; awardTitle: string; placement: number };
async function winnerStudents(chapter: string): Promise<WinnerStudent[]> {
  return all<WinnerStudent>(`SELECT aw.id AS winnerId, r.id AS registrationId, u.first_name || ' ' || u.last_name AS studentName,
    COALESCE(s.name, 'Independent') AS schoolName, p.title AS projectTitle, aw.title AS awardTitle, aw.placement
    FROM award_winners aw JOIN projects p ON p.id = aw.project_id JOIN registrations r ON r.project_id = p.id AND r.role = 'student' AND r.status = 'approved'
    JOIN users u ON u.id = r.user_id LEFT JOIN schools s ON s.id = r.school_id WHERE aw.chapter_slug = ? ORDER BY aw.title, aw.placement, u.last_name, u.first_name`, chapter);
}

function fillData(item: WinnerStudent, eventDate: string | null): Record<string, { type: string; text: string }> {
  const values: Record<string, string> = { student_name: item.studentName, school_name: item.schoolName, project_title: item.projectTitle, award_title: item.awardTitle, placement: `${item.placement}${item.placement === 1 ? "st" : item.placement === 2 ? "nd" : "rd"}`, event_date: eventDate ?? "NJSRS Fair" };
  return Object.fromEntries(Object.entries({ ...values, ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key.toUpperCase(), value])) }).map(([key, value]) => [key, { type: "text", text: value }]));
}

export async function createCanvaCertificateBatchAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const loaded = await admin(fd); if (!loaded) return { error: "You don't have permission to generate certificates." };
  const template = await first<{ template_id: string; template_kind: string }>("SELECT template_id, template_kind FROM canva_template_settings WHERE chapter_slug = ? AND active = 1", loaded.chapter);
  if (!template?.template_id) return { error: "Save and inspect a Canva template before generating certificates." };
  const winners = await winnerStudents(loaded.chapter); if (!winners.length) return { error: "Record official award winners before generating certificates." };
  const chapter = await first<{ event_date: string | null }>("SELECT event_date FROM chapters WHERE slug = ?", loaded.chapter);
  const batchId = newId(); await run("INSERT INTO canva_certificate_batches (id, chapter_slug, status, total, created_by) VALUES (?, ?, 'running', ?, ?)", batchId, loaded.chapter, winners.length, loaded.ctx.user.id);
  let created = 0;
  for (const [index, winner] of winners.entries()) {
    const jobId = newId();
    try {
      const body = { type: template.template_kind === "design" ? "create_from_design" : "create_from_brand_template", ...(template.template_kind === "design" ? { design_id: template.template_id } : { brand_template_id: template.template_id }), data: fillData(winner, chapter?.event_date ?? null) };
      const result = await canvaRequest<{ job: { id: string } }>(loaded.chapter, "/autofills", { method: "POST", body: JSON.stringify(body) });
      await run(`INSERT INTO canva_certificate_jobs (id, batch_id, chapter_slug, winner_id, registration_id, order_index, student_name, school_name, project_title, award_title, placement, status, autofill_job_id, file_name)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'autofill_pending', ?, ?)`, jobId, batchId, loaded.chapter, winner.winnerId, winner.registrationId, index + 1, winner.studentName, winner.schoolName, winner.projectTitle, winner.awardTitle, winner.placement, result.job.id, `${index + 1}_${winner.studentName.replace(/[^a-zA-Z0-9]+/g, "_")}_${winner.awardTitle.replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`); created++;
    } catch (error) { await run(`INSERT INTO canva_certificate_jobs (id, batch_id, chapter_slug, winner_id, registration_id, order_index, student_name, school_name, project_title, award_title, placement, status, error_message, file_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'failed', ?, ?)`, jobId, batchId, loaded.chapter, winner.winnerId, winner.registrationId, index + 1, winner.studentName, winner.schoolName, winner.projectTitle, winner.awardTitle, winner.placement, String(error instanceof Error ? error.message : error).slice(0, 2000), `${index + 1}_certificate.pdf`); }
  }
  await run("UPDATE canva_certificate_batches SET total = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", winners.length, created ? "running" : "failed", batchId);
  await audit(loaded.ctx.user.id, loaded.chapter, "canva.certificates.create", batchId, `${created}/${winners.length} Autofill jobs created`); refresh(loaded.chapter);
  return { message: `Certificate batch created: ${created}/${winners.length} Canva jobs started. Refresh status to continue exporting PDFs.`, ok: Date.now() };
}

export async function syncCanvaCertificateBatchAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const loaded = await admin(fd); if (!loaded) return { error: "You don't have permission to sync certificates." };
  const batchId = str(fd, "batchId"); const jobs = await all<{ id: string; status: string; autofill_job_id: string | null; design_id: string | null; export_job_id: string | null; order_index: number; student_name: string; award_title: string }>("SELECT id, status, autofill_job_id, design_id, export_job_id, order_index, student_name, award_title FROM canva_certificate_jobs WHERE batch_id = ? AND chapter_slug = ? ORDER BY order_index", batchId, loaded.chapter);
  if (!jobs.length) return { error: "Certificate batch not found." };
  for (const job of jobs) {
    try {
      if (job.status === "autofill_pending" && job.autofill_job_id) {
        const result = await canvaRequest<{ job: { status: string; result?: { design?: { id: string; urls?: { edit_url?: string; view_url?: string } } }; error?: string } }>(loaded.chapter, `/autofills/${encodeURIComponent(job.autofill_job_id)}`);
        if (result.job.status === "failed") { await run("UPDATE canva_certificate_jobs SET status = 'failed', error_message = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", String(result.job.error || "Autofill failed"), job.id); continue; }
        if (result.job.status === "success" && result.job.result?.design?.id) { const design = result.job.result.design; const exported = await canvaRequest<{ job: { id: string } }>(loaded.chapter, "/exports", { method: "POST", body: JSON.stringify({ design_id: design.id, format: { type: "pdf", size: "letter" } }) }); await run("UPDATE canva_certificate_jobs SET status = 'export_pending', design_id = ?, design_url = ?, export_job_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", design.id, design.urls?.edit_url || design.urls?.view_url || null, exported.job.id, job.id); }
      } else if (job.status === "export_pending" && job.export_job_id) {
        const result = await canvaRequest<{ job: { status: string; urls?: string[]; error?: string } }>(loaded.chapter, `/exports/${encodeURIComponent(job.export_job_id)}`);
        if (result.job.status === "failed") { await run("UPDATE canva_certificate_jobs SET status = 'failed', error_message = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", String(result.job.error || "PDF export failed"), job.id); continue; }
        if (result.job.status === "success" && result.job.urls?.[0]) { const pdf = await fetch(result.job.urls[0]); if (!pdf.ok) throw new Error("Could not download the Canva PDF."); const key = `certificates/${loaded.chapter}/${batchId}/${job.order_index}_${job.student_name.replace(/[^a-zA-Z0-9]+/g, "_")}_${job.award_title.replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`; await env().UPLOADS.put(key, await pdf.arrayBuffer(), { httpMetadata: { contentType: "application/pdf" } }); await run("UPDATE canva_certificate_jobs SET status = 'ready', r2_key = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", key, job.id); }
      }
    } catch (error) { await run("UPDATE canva_certificate_jobs SET status = 'failed', error_message = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", String(error instanceof Error ? error.message : error).slice(0, 2000), job.id); }
  }
  const summary = await first<{ total: number; ready: number; failed: number }>("SELECT COUNT(*) AS total, SUM(status = 'ready') AS ready, SUM(status = 'failed') AS failed FROM canva_certificate_jobs WHERE batch_id = ?", batchId);
  const ready = summary?.ready ?? 0; const failed = summary?.failed ?? 0; const total = summary?.total ?? 0; const complete = ready + failed === total; await run("UPDATE canva_certificate_batches SET status = ?, completed = ?, error_message = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", complete ? (failed ? "failed" : "ready") : "running", ready, failed ? `${failed} certificate job(s) failed.` : "", batchId);
  refresh(loaded.chapter); return { message: complete ? `Certificate batch finished: ${summary?.ready ?? 0} ready, ${summary?.failed ?? 0} failed.` : `Certificate status refreshed: ${summary?.ready ?? 0} ready so far.`, ok: Date.now() };
}
