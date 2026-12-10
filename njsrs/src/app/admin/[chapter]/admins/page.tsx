import { listChapterAdmins, requireChapterAdmin } from "@/lib/admin";
import { addChapterAdminAction, removeChapterAdminAction } from "@/app/actions/admin";
import ActionForm from "@/components/ActionForm";
import InlineAction from "@/components/InlineAction";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, dangerButtonClass, secondaryButtonClass } from "@/components/ui";

type Props = { params: Promise<{ chapter: string }> };

export default async function ChapterAdminsPage({ params }: Props) {
  const { chapter: slug } = await params;
  const { chapter, scope } = await requireChapterAdmin(slug);
  const admins = await listChapterAdmins(slug);

  return (
    <div className="space-y-6">
      <Card title="NJSRS administrators">
        <p className="mb-4 text-sm font-light">
          Event administrators can review registrations, edit NJSRS settings, and manage the event. Full NJSRS
          administrators can manage all administrator access.
        </p>
        {admins.length === 0 ? (
          <p className="text-sm font-light">No NJSRS event administrators yet.</p>
        ) : (
          <ul className="divide-y divide-brand-pale text-sm">
            {admins.map((a) => (
              <li key={a.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="font-medium">
                    {a.first_name} {a.last_name}
                  </span>{" "}
                  · {a.email}
                  {!a.has_password && <span className="block text-xs text-amber-700">Invited; hasn&apos;t set a password yet</span>}
                </span>
                {scope.national && (
                  <InlineAction
                    action={removeChapterAdminAction}
                    fields={{ chapter: slug, userId: a.user_id }}
                    label="Remove"
                    className={dangerButtonClass}
                    confirm={`Remove ${a.first_name} ${a.last_name} as an NJSRS administrator?`}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {scope.national ? (
        <Card title="Add an admin">
          <ActionForm action={addChapterAdminAction} className="space-y-4" resetOnSuccess>
            <input type="hidden" name="chapter" value={slug} />
            <Field label="Email" required hint="If they don't have an account yet, fill in their name and we'll email them a link to set a password.">
              <Input name="email" type="email" required maxLength={254} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name">
                <Input name="firstName" maxLength={80} />
              </Field>
              <Field label="Last name">
                <Input name="lastName" maxLength={80} />
              </Field>
            </div>
            <SubmitButton className={secondaryButtonClass} pendingText="Adding...">
              Add admin
            </SubmitButton>
          </ActionForm>
        </Card>
      ) : (
        <p className="text-sm font-light">Only a full NJSRS administrator can add or remove administrators.</p>
      )}
    </div>
  );
}
