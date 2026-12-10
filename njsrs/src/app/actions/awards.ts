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
       active = 1, updated_at = unixepoch()`,
    id, ctx.slug, str(fd, "tier", 60) || "Supporter", name, str(fd, "logo", 300), str(fd, "url", 300),
    str(fd, "amount", 100), text(fd, "notes", 1000), Number(str(fd, "sortOrder")) || 0
  );
  await audit(ctx.user.id, ctx.slug, "sponsor.save", id, name);
  refresh(ctx.slug);
  return { message: "Sponsor saved." };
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
