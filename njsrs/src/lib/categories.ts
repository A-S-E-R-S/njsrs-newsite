import "server-only";
import { all, audit, first, newId, run } from "@/lib/db";
import { getChapter } from "@/lib/chapters";

export type ProjectCategory = {
  id: string;
  chapter_slug: string;
  name: string;
  active: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export async function listCategories(chapterSlug: string, includeInactive = false): Promise<ProjectCategory[]> {
  const rows = await all<ProjectCategory>(
    `SELECT * FROM project_categories WHERE chapter_slug = ? ${includeInactive ? "" : "AND active = 1"} ORDER BY sort_order, name`,
    chapterSlug
  ).catch(() => []);
  if (rows.length) return rows;
  const chapter = await getChapter(chapterSlug);
  return (chapter?.categories ?? []).map((name, index) => ({
    id: `${chapterSlug}:legacy:${index}`,
    chapter_slug: chapterSlug,
    name,
    active: 1,
    sort_order: index,
    created_at: "",
    updated_at: "",
  }));
}

export async function activeCategoryNames(chapterSlug: string): Promise<string[]> {
  return (await listCategories(chapterSlug)).map((category) => category.name);
}

export async function ensureCategory(chapterSlug: string, name: string): Promise<ProjectCategory | null> {
  return first<ProjectCategory>("SELECT * FROM project_categories WHERE chapter_slug = ? AND name = ? AND active = 1", chapterSlug, name);
}

export function categoryId(chapterSlug: string, name: string): string {
  const safe = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${chapterSlug}:category:${safe || newId()}`;
}

export async function assignProjectCategory(chapterSlug: string, projectId: string, category: Pick<ProjectCategory, "id" | "name">, actorId: string, detail = "admin assignment") {
  await run("UPDATE projects SET category_id = ?, focus = ?, focus_other = '', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", category.id, category.name, projectId, chapterSlug);
  await audit(actorId, chapterSlug, "project.category.assign", projectId, `${category.name} · ${detail}`);
}
