"use server";

import { revalidatePath } from "next/cache";
import { all, audit, first, newId, run } from "@/lib/db";
import { adminForChapter } from "@/lib/admin";
import { type ActionState, str, text } from "@/lib/form";

const DENIED: ActionState = { error: "You don't have permission to manage NJSRS awards and sponsors." };

async function admin(fd: FormData) {
  const slug = str(fd, "chapter");
  const ctx = slug ? await adminForChapter(slug) : null;
  return ctx ? { ...ctx, slug } : null;
}

function refresh(slug: string) {
  revalidatePath(`/admin/${slug}/awards`);
  revalidatePath("/");
  revalidatePath("/donate");
  revalidatePath("/competition");
}

export async function saveSponsorAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  const id = str(fd, "id") || newId();
  const name = str(fd, "name", 200);
  if (!name) return { error: "Sponsor name is required." };
  await run(
    `INSERT INTO sponsors (id, chapter_slug, tier, name, logo, url, amount, notes, sort_order, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT(id) DO UPDATE SET tier = excluded.tier, name = excluded.name, logo = excluded.logo,
       url = excluded.url, amount = excluded.amount, notes = excluded.notes, sort_order = excluded.sort_order,
       updated_at = unixepoch()`,
    id, ctx.slug, str(fd, "tier", 60) || "Supporter", name, str(fd, "logo", 300), str(fd, "url", 300),
    str(fd, "amount", 100), text(fd, "notes", 1000), Number(str(fd, "sortOrder")) || 0
  );
  await audit(ctx.user.id, ctx.slug, "sponsor.save", id, name);
  refresh(ctx.slug);
  return { message: "Sponsor saved." };
}

export async function toggleSponsorVisibilityAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  const id = str(fd, "id");
  const visible = str(fd, "visible") === "1" ? 1 : 0;
  const res = await run("UPDATE sponsors SET active = ?, updated_at = unixepoch() WHERE id = ? AND chapter_slug = ?", visible, id, ctx.slug);
  if (!res.meta.changes) return { error: "Sponsor not found." };
  await audit(ctx.user.id, ctx.slug, visible ? "sponsor.show" : "sponsor.hide", id);
  refresh(ctx.slug);
  return { message: visible ? "Sponsor is publicly visible again." : "Sponsor hidden from public pages." };
}

export async function deleteSponsorAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  const res = await run("DELETE FROM sponsors WHERE id = ? AND chapter_slug = ?", str(fd, "id"), ctx.slug);
  if (!res.meta.changes) return { error: "Sponsor not found." };
  await audit(ctx.user.id, ctx.slug, "sponsor.delete", str(fd, "id"));
  refresh(ctx.slug);
  return { message: "Sponsor removed." };
}

export async function saveSpecialAwardAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  const id = str(fd, "id") || newId();
  const name = str(fd, "name", 200);
  if (!name) return { error: "Award name is required." };
  await run(
    `INSERT INTO special_awards (id, chapter_slug, name, donor, description, sort_order, active)
     VALUES (?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, donor = excluded.donor, description = excluded.description,
       sort_order = excluded.sort_order, active = 1, updated_at = unixepoch()`,
    id, ctx.slug, name, str(fd, "donor", 200), text(fd, "description", 2000), Number(str(fd, "sortOrder")) || 0
  );
  await audit(ctx.user.id, ctx.slug, "special_award.save", id, name);
  refresh(ctx.slug);
  return { message: "Special award saved." };
}

export async function deleteSpecialAwardAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  const res = await run("DELETE FROM special_awards WHERE id = ? AND chapter_slug = ?", str(fd, "id"), ctx.slug);
  if (!res.meta.changes) return { error: "Special award not found." };
  await audit(ctx.user.id, ctx.slug, "special_award.delete", str(fd, "id"));
  refresh(ctx.slug);
  return { message: "Special award removed." };
}

export async function assignSpecialAwardJudgeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  const awardId = str(fd, "awardId");
  const judgeId = str(fd, "judgeId");
  const valid = await first<{ id: string }>(
    `SELECT sa.id FROM special_awards sa JOIN registrations r ON r.chapter_slug = sa.chapter_slug
     WHERE sa.id = ? AND sa.chapter_slug = ? AND r.id = ? AND r.role = 'judge' AND r.status = 'approved'`, awardId, ctx.slug, judgeId
  );
  if (!valid) return { error: "Choose an active award and approved judge." };
  await run("INSERT OR IGNORE INTO special_award_judges (award_id, judge_registration_id) VALUES (?, ?)", awardId, judgeId);
  await audit(ctx.user.id, ctx.slug, "special_award.judge.assign", awardId, judgeId);
  refresh(ctx.slug);
  return { message: "Judge assigned." };
}

export async function removeSpecialAwardJudgeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  await run("DELETE FROM special_award_judges WHERE award_id = ? AND judge_registration_id = ?", str(fd, "awardId"), str(fd, "judgeId"));
  await audit(ctx.user.id, ctx.slug, "special_award.judge.remove", str(fd, "awardId"), str(fd, "judgeId"));
  refresh(ctx.slug);
  return { message: "Judge removed." };
}

export async function saveAwardWinnerAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  const id = str(fd, "id");
  const awardType = str(fd, "awardType");
  const projectId = str(fd, "projectId");
  const title = str(fd, "title", 200);
  if (!["special", "oral", "poster", "final"].includes(awardType) || !projectId || !title) return { error: "Choose an award type, project, and award title." };
  const valid = await first<{ id: string }>("SELECT id FROM projects WHERE id = ? AND chapter_slug = ?", projectId, ctx.slug);
  if (!valid) return { error: "Choose a project from this event." };
  const awardId = str(fd, "awardId") || null;
  const roundId = str(fd, "roundId") || null;
  const placement = Math.max(1, Math.min(3, Number(str(fd, "placement")) || 1));
  if (id) await run(`UPDATE award_winners SET award_type = ?, award_id = ?, round_id = ?, placement = ?, project_id = ?, title = ?, notes = ?, source = 'manual', selected_by = ? WHERE id = ? AND chapter_slug = ?`, awardType, awardId, roundId, placement, projectId, title, text(fd, "notes", 1000), ctx.user.id, id, ctx.slug);
  else await run(`INSERT INTO award_winners (id, chapter_slug, award_type, award_id, round_id, placement, project_id, title, notes, selected_by, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual')`, newId(), ctx.slug, awardType, awardId, roundId, placement, projectId, title, text(fd, "notes", 1000), ctx.user.id);
  if (awardType === "oral" && placement === 1) await run("UPDATE registrations SET fair_selected = 1, updated_at = CURRENT_TIMESTAMP WHERE project_id = ? AND chapter_slug = ? AND role = 'student'", projectId, ctx.slug);
  await audit(ctx.user.id, ctx.slug, "award_winner.save", projectId, title);
  refresh(ctx.slug);
  return { message: "Award winner recorded." };
}

export async function deleteAwardWinnerAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  await run("DELETE FROM award_winners WHERE id = ? AND chapter_slug = ?", str(fd, "id"), ctx.slug);
  await audit(ctx.user.id, ctx.slug, "award_winner.delete", str(fd, "id"));
  refresh(ctx.slug);
  return { message: "Award winner removed." };
}

export async function saveCanvaTemplateAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  const url = str(fd, "templateUrl", 500).trim();
  const templateId = str(fd, "templateId", 200).trim();
  const kind = str(fd, "templateKind") === "design" ? "design" : "brand_template";
  if (!url || !/^https:\/\/(www\.)?canva\.com\//i.test(url)) return { error: "Paste a Canva template or design link beginning with https://www.canva.com/. Do not upload a file." };
  const extracted = templateId || url.match(/\/design\/([A-Za-z0-9_-]+)/i)?.[1] || "";
  await run(
    `INSERT INTO canva_template_settings (id, chapter_slug, template_url, template_id, template_kind, notes)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(chapter_slug) DO UPDATE SET template_url = excluded.template_url, template_id = excluded.template_id,
       template_kind = excluded.template_kind, notes = excluded.notes, active = 1, updated_at = CURRENT_TIMESTAMP`,
    newId(), ctx.slug, url, extracted, kind, text(fd, "notes", 1000)
  );
  await audit(ctx.user.id, ctx.slug, "canva.template.save", ctx.slug, extracted || url);
  refresh(ctx.slug);
  return { message: extracted ? "Canva template reference saved." : "Canva link saved. Add the Canva template ID before enabling Autofill.", ok: Date.now() };
}

export async function removeCanvaTemplateAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await admin(fd);
  if (!ctx) return DENIED;
  await run("DELETE FROM canva_template_settings WHERE chapter_slug = ?", ctx.slug);
  await audit(ctx.user.id, ctx.slug, "canva.template.remove", ctx.slug);
  refresh(ctx.slug);
  return { message: "Canva template reference removed." };
}
