import { requireChapterAdmin } from "@/lib/admin";
import { all } from "@/lib/db";
import { listCategories } from "@/lib/categories";
import { approveCategorySwitchAction, archiveCategoryAction, mergeCategoriesAction, saveCategoryAction } from "@/app/actions/categories";
import InlineAction from "@/components/InlineAction";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, Select, dangerButtonClass, secondaryButtonClass } from "@/components/ui";

type Props = { params: Promise<{ chapter: string }> };

export default async function ChapterCategoriesPage({ params }: Props) {
  const { chapter: slug } = await params;
  await requireChapterAdmin(slug);
  const categories = await listCategories(slug, true);
  const active = categories.filter((category) => category.active);
  const switchRequests = await all<{ id: string; project_id: string; project_title: string; requested_category: string; reason: string; first_name: string; last_name: string; created_at: string }>(`SELECT csr.id, csr.project_id, p.title AS project_title, pc.name AS requested_category, csr.reason, u.first_name, u.last_name, csr.created_at FROM category_switch_requests csr JOIN projects p ON p.id = csr.project_id JOIN project_categories pc ON pc.id = csr.requested_category_id LEFT JOIN users u ON u.id = csr.requested_by WHERE csr.chapter_slug = ? AND csr.status = 'pending' ORDER BY csr.created_at`, slug).catch(() => []);
  return (
    <div className="space-y-6">
      <Card title="Project categories">
        <p className="text-sm font-light leading-relaxed">Students choose a research-area preference. Administrators assign the official competition category after reviewing the project. Categories can be added, renamed, merged, or retired without losing project records.</p>
        <div className="mt-5 space-y-3">
          {categories.map((category) => <div key={category.id} className="border-2 border-brand-pale p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-medium">{category.name}</p><p className="text-xs text-ink-soft">{category.active ? "Available as a student preference and admin assignment" : "Retired; kept for historical records"}</p></div>{category.active && <InlineAction action={archiveCategoryAction} fields={{ chapter: slug, id: category.id }} label="Retire" className={dangerButtonClass} confirm="Retire this category from future choices? Existing assigned projects must be moved first." />}</div>
            {category.active && <ActionForm action={saveCategoryAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_140px_auto]"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="id" value={category.id} /><Field label="Category name"><Input name="name" defaultValue={category.name} required maxLength={160} /></Field><Field label="Order"><Input name="sortOrder" type="number" min="0" defaultValue={category.sort_order} /></Field><div className="self-end"><SubmitButton className={secondaryButtonClass}>Save</SubmitButton></div></ActionForm>}
          </div>)}
          {categories.length === 0 && <p className="text-sm font-light">No categories exist yet. Add the first one below.</p>}
        </div>
        <div className="mt-6 border-t-2 border-brand-pale pt-5"><h3 className="font-bold">Add category</h3><ActionForm action={saveCategoryAction} className="mt-3 grid gap-3 sm:grid-cols-[1fr_140px_auto]" resetOnSuccess><input type="hidden" name="chapter" value={slug} /><Field label="Category name" required><Input name="name" required maxLength={160} placeholder="Environmental and Earth Sciences" /></Field><Field label="Order"><Input name="sortOrder" type="number" min="0" defaultValue={active.length} /></Field><div className="self-end"><SubmitButton>Add category</SubmitButton></div></ActionForm></div>
      </Card>
      {active.length >= 2 && <Card title="Merge categories">
        <p className="text-sm font-light">Merging moves every assigned project, room assignment, and proctor assignment from the source category into the target category. The source category is then retired; project history is preserved.</p>
        <ActionForm action={mergeCategoriesAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]" resetOnSuccess><input type="hidden" name="chapter" value={slug} /><Field label="Merge this category"><Select name="sourceId" required defaultValue=""><option value="">Choose source</option>{active.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></Field><Field label="Into this category"><Select name="targetId" required defaultValue=""><option value="">Choose target</option>{active.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></Field><div className="self-end"><SubmitButton className={dangerButtonClass} confirm="Merge these categories? All assigned projects will move into the target category and the source will be retired.">Merge categories</SubmitButton></div></ActionForm>
      </Card>}
      {switchRequests.length > 0 && <Card title="Preliminary-judge category requests">
        <p className="text-sm font-light">Judges can suggest a better category during preliminary review. Nothing changes until an administrator approves it.</p>
        <div className="mt-4 space-y-3">{switchRequests.map((request) => <div key={request.id} className="border-2 border-brand-pale p-4"><p className="font-medium">{request.project_title}</p><p className="text-sm font-light">Requested by {request.first_name} {request.last_name} · Move to <strong>{request.requested_category}</strong></p><p className="mt-2 whitespace-pre-line text-sm">{request.reason}</p><ActionForm action={approveCategorySwitchAction} className="mt-3 flex flex-wrap items-end gap-3"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="requestId" value={request.id} /><Field label="Admin note"><Input name="note" maxLength={2000} placeholder="Optional note" /></Field><SubmitButton name="decision" value="approved" className={secondaryButtonClass}>Approve switch</SubmitButton><SubmitButton name="decision" value="rejected" className={dangerButtonClass} confirm="Decline this category-switch request?">Decline</SubmitButton></ActionForm></div>)}</div>
      </Card>}
      <Card title="How assignment works"><ol className="list-decimal space-y-2 pl-5 text-sm font-light"><li>Students select the research area that best matches their project; this is only a preference.</li><li>Admins assign or change the official competition category after reviewing the project.</li><li>Preliminary judges may request a category switch with a reason. The category changes only after an administrator approves it.</li><li>Changing or merging categories updates future judging and room assignments without deleting project records.</li></ol></Card>
    </div>
  );
}
