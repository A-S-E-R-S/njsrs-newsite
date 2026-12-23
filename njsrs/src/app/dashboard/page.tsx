import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminScope, isAnyAdmin, requireVerifiedUser } from "@/lib/auth";
import { getUserRegistrations } from "@/lib/registrations";
import { ROLE_LABELS } from "@/lib/options";
import { getUserProctorChapters } from "@/lib/proctors";
import { getUserVolunteerChapters } from "@/lib/volunteers";
import { PageShell, StatusBadge, TextLink } from "@/components/ui";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

export default async function DashboardPage() {
  const user = await requireVerifiedUser("/dashboard");
  const [registrations, proctorChapters, volunteerChapters, scope] = await Promise.all([getUserRegistrations(user.id), getUserProctorChapters(user.id), getUserVolunteerChapters(user.id), getAdminScope(user)]);
  const admin = isAnyAdmin(scope);

  if (registrations.length === 0 && proctorChapters.length === 0 && volunteerChapters.length === 1 && !admin) redirect(`/dashboard/${volunteerChapters[0].chapter_slug}`);
  if (registrations.length === 0 && proctorChapters.length === 1 && volunteerChapters.length === 0 && !admin) redirect(`/dashboard/${proctorChapters[0].chapter_slug}`);
  if (registrations.length === 1 && !admin) redirect(`/dashboard/${registrations[0].chapter_slug}`);
  if (registrations.length === 0 && admin) redirect("/admin");

  return (
    <PageShell eyebrow="Dashboard" title={`Welcome, ${user.firstName}`}>
      {admin && (
        <Link
          href="/admin"
          className="mb-8 block border-2 border-brand bg-brand p-5 text-white transition hover:bg-brand-dark"
        >
          <span className="font-condensed text-xl uppercase tracking-tight">Admin panel</span>
          <span className="mt-1 block text-sm font-light text-brand-pale">
            {scope.national ? "NJSRS admin: all event data" : `Manage ${scope.chapters.length} event record${scope.chapters.length === 1 ? "" : "s"}`}
          </span>
        </Link>
      )}

      {registrations.length === 0 && proctorChapters.length === 0 && volunteerChapters.length === 0 ? (
        <p className="font-light">
          You aren&apos;t registered for NJSRS yet. <TextLink href="/register">Register now</TextLink>.
        </p>
      ) : (
        <div className="space-y-4">
          {registrations.map((r) => (
            <Link
              key={r.id}
              href={`/dashboard/${r.chapter_slug}`}
              className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand-pale p-5 transition hover:border-brand"
            >
              <span>
                <span className="block text-lg font-bold">
                  {r.chapter_name} ({r.chapter_short_name})
                </span>
                <span className="text-sm font-light">
                  {ROLE_LABELS[r.role]}
                  {r.school_name ? ` · ${r.school_name}` : ""}
                </span>
              </span>
              <StatusBadge status={r.status} />
            </Link>
          ))}
          {proctorChapters.map((p) => <Link key={`proctor-${p.chapter_slug}`} href={`/dashboard/${p.chapter_slug}`} className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand-pale p-5 transition hover:border-brand"><span><span className="block text-lg font-bold">{p.chapter_name} ({p.chapter_short_name})</span><span className="text-sm font-light">Proctor</span></span><StatusBadge status="approved" /></Link>)}
          {volunteerChapters.map((v) => <Link key={`volunteer-${v.chapter_slug}`} href={`/dashboard/${v.chapter_slug}`} className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand-pale p-5 transition hover:border-brand"><span><span className="block text-lg font-bold">{v.chapter_name} ({v.chapter_short_name})</span><span className="text-sm font-light">Fair-day volunteer</span></span><StatusBadge status="approved" /></Link>)}
        </div>
      )}

      <p className="mt-10 text-sm font-light">
        <TextLink href="/register">Register for NJSRS</TextLink> ·{" "}
        <TextLink href="/account">Account settings</TextLink>
      </p>
    </PageShell>
  );
}
