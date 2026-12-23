"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { audit, first, newId, run } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { assignProjectCategory, categoryId } from "@/lib/categories";
import { type ActionState, str, text } from "@/lib/form";

function refresh(slug: string) {
  revalidatePath(`/admin/${slug}/categories`);
  revalidatePath(`/register/${slug}/student`);
  revalidatePath(`/dashboard/${slug}`);
  revalidatePath(`/admin/${slug}/judging`);
  revalidatePath(`/admin/${slug}/day-of`);
  revalidatePath(`/admin/${slug}/proctors`);
}

export async function saveCategoryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage this chapter." };
  const id = str(fd, "id");
  const name = str(fd, "name", 160);
  const sortOrder = Math.max(0, Math.min(999, Number(str(fd, "sortOrder")) || 0));
  if (name.length < 2) return { error: "Enter a category name." };
  const duplicate = await first<{ id: string }>("SELECT id FROM project_categories WHERE chapter_slug = ? AND lower(name) = lower(?) AND id != ?", chapter, name, id || "");
  if (duplicate) return { error: "That category already exists." };
  try {
    if (id) {
      const previous = await first<{ name: string }>("SELECT name FROM project_categories WHERE id = ? AND chapter_slug = ?", id, chapter);
      await run("UPDATE project_categories SET name = ?, sort_order = ?, active = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", name, sortOrder, id, chapter);
      if (previous && previous.name !== name) {
        await run("UPDATE projects SET focus = ?, updated_at = CURRENT_TIMESTAMP WHERE chapter_slug = ? AND category_id = ?", name, chapter, id);
        await run("UPDATE proctor_assignments SET category = ? WHERE chapter_slug = ? AND category = ?", name, chapter, previous.name);
        await run("UPDATE judging_room_assignments SET category = ? WHERE chapter_slug = ? AND category = ?", name, chapter, previous.name);
      }
    } else {
      await run("INSERT INTO project_categories (id, chapter_slug, name, sort_order) VALUES (?, ?, ?, ?)", categoryId(chapter, name), chapter, name, sortOrder);
    }
  } catch {
    return { error: "The category could not be saved. Check that its name is unique." };
  }
  await audit(ctx.user.id, chapter, id ? "category.rename" : "category.create", id || null, name);
  refresh(chapter);
  return { message: id ? "Category updated." : "Category added.", ok: Date.now() };
}

export async function archiveCategoryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage this chapter." };
  const id = str(fd, "id");
  const assigned = await first<{ n: number }>("SELECT COUNT(*) AS n FROM projects WHERE chapter_slug = ? AND category_id = ?", chapter, id);
  if ((assigned?.n ?? 0) > 0) return { error: "This category still has assigned projects. Merge or reassign those projects before removing it." };
  await run("UPDATE project_categories SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", id, chapter);
  await audit(ctx.user.id, chapter, "category.archive", id);
  refresh(chapter);
  return { message: "Category removed from future choices.", ok: Date.now() };
}

export async function mergeCategoriesAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage this chapter." };
  const sourceId = str(fd, "sourceId");
  const targetId = str(fd, "targetId");
  if (!sourceId || !targetId || sourceId === targetId) return { error: "Choose two different categories." };
  const [source, target] = await Promise.all([
    first<{ id: string; name: string }>("SELECT id, name FROM project_categories WHERE id = ? AND chapter_slug = ?", sourceId, chapter),
    first<{ id: string; name: string }>("SELECT id, name FROM project_categories WHERE id = ? AND chapter_slug = ? AND active = 1", targetId, chapter),
  ]);
  if (!source || !target) return { error: "Choose valid active categories." };
  await run("UPDATE projects SET category_id = ?, focus = ?, focus_other = '', updated_at = CURRENT_TIMESTAMP WHERE chapter_slug = ? AND category_id = ?", target.id, target.name, chapter, source.id);
  await run("UPDATE proctor_assignments SET category = ? WHERE chapter_slug = ? AND category = ?", target.name, chapter, source.name);
  await run("UPDATE judging_room_assignments SET category = ? WHERE chapter_slug = ? AND category = ?", target.name, chapter, source.name);
  await run("UPDATE project_categories SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", source.id, chapter);
  await audit(ctx.user.id, chapter, "category.merge", source.id, `${source.name} → ${target.name}`);
  refresh(chapter);
  return { message: `Merged ${source.name} into ${target.name}.`, ok: Date.now() };
}

export async function approveCategorySwitchAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage this chapter." };
  const requestId = str(fd, "requestId");
  const decision = str(fd, "decision");
  const note = text(fd, "note", 2000);
  const request = await first<{ id: string; project_id: string; requested_category_id: string; status: string }>("SELECT id, project_id, requested_category_id, status FROM category_switch_requests WHERE id = ? AND chapter_slug = ?", requestId, chapter);
  const category = await first<{ id: string; name: string }>("SELECT id, name FROM project_categories WHERE id = ? AND chapter_slug = ? AND active = 1", request?.requested_category_id ?? "", chapter);
  if (!request || !category || request.status !== "pending") return { error: "That category-switch request is no longer pending." };
  if (decision === "approved") {
    await run("UPDATE projects SET category_id = ?, focus = ?, focus_other = '', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", category.id, category.name, request.project_id, chapter);
  }
  await run("UPDATE category_switch_requests SET status = ?, admin_note = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?", decision === "approved" ? "approved" : "rejected", note, request.id);
  await audit(ctx.user.id, chapter, `category.switch.${decision}`, request.project_id, `${category.name}${note ? ` · ${note}` : ""}`);
  refresh(chapter);
  return { message: decision === "approved" ? "Category switch approved." : "Category switch declined.", ok: Date.now() };
}

export async function assignProjectCategoryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = await adminForChapter(chapter);
  if (!ctx) return { error: "You don't have permission to manage this chapter." };
  const projectId = str(fd, "projectId");
  const categoryIdValue = str(fd, "categoryId");
  const category = await first<{ id: string; name: string }>("SELECT id, name FROM project_categories WHERE id = ? AND chapter_slug = ? AND active = 1", categoryIdValue, chapter);
  if (!projectId || !category) return { error: "Choose an active category." };
  await assignProjectCategory(chapter, projectId, category, ctx.user.id, "admin assignment");
  refresh(chapter);
  return { message: `Project assigned to ${category.name}.`, ok: Date.now() };
}

export async function requestCategorySwitchAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user?.emailVerified) return { error: "Please log in and verify your email first." };
  const chapter = str(fd, "chapter");
  const projectId = str(fd, "projectId");
  const roundId = str(fd, "roundId");
  const requestedCategoryId = str(fd, "categoryId");
  const reason = text(fd, "reason", 2000);
  const judge = await first<{ id: string }>("SELECT r.id FROM registrations r JOIN judging_rounds jr ON jr.chapter_slug = r.chapter_slug WHERE r.user_id = ? AND r.chapter_slug = ? AND r.role = 'judge' AND r.status = 'approved' AND jr.id = ?", user.id, chapter, roundId);
  const assignment = await first<{ id: string }>("SELECT ja.id FROM judge_assignments ja JOIN registrations r ON r.id = ja.judge_registration_id JOIN judging_rounds jr ON jr.id = ja.round_id WHERE ja.project_id = ? AND ja.round_id = ? AND r.id = ? AND jr.format = 'preliminary'", projectId, roundId, judge?.id ?? "");
  const category = await first<{ id: string }>("SELECT id FROM project_categories WHERE id = ? AND chapter_slug = ? AND active = 1", requestedCategoryId, chapter);
  if (!assignment || !category || reason.length < 5) return { error: "Choose a category and briefly explain why the project may fit better there." };
  const existing = await first<{ id: string }>("SELECT id FROM category_switch_requests WHERE chapter_slug = ? AND project_id = ? AND requested_category_id = ? AND status = 'pending'", chapter, projectId, requestedCategoryId);
  if (existing) return { error: "A request for this project and category is already waiting for administrator review." };
  await run("INSERT INTO category_switch_requests (id, chapter_slug, project_id, requested_category_id, requested_by, round_id, reason) VALUES (?, ?, ?, ?, ?, ?, ?)", newId(), chapter, projectId, requestedCategoryId, judge!.id, roundId, reason);
  await audit(user.id, chapter, "category.switch.request", projectId, reason);
  revalidatePath(`/dashboard/${chapter}`);
  return { message: "Category-switch request sent to the NJSRS administrators.", ok: Date.now() };
}
