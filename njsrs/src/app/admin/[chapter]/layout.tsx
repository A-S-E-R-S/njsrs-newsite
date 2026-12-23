import Link from "next/link";
import { requireChapterAdmin } from "@/lib/admin";
import AdminTabs from "@/components/admin/AdminTabs";

export default async function ChapterAdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ chapter: string }>;
}) {
  const { chapter: slug } = await params;
  const { chapter, scope } = await requireChapterAdmin(slug);
  const groups = [
    { label: "Dashboard", tabs: [{ href: `/admin/${slug}`, label: "Overview" }] },
    { label: "Event day", tabs: [{ href: `/admin/${slug}/day-of`, label: "Check-in & print" }, { href: `/admin/${slug}/volunteers`, label: "Fair-day volunteers" }] },
    { label: "People & registration", tabs: [
      { href: `/admin/${slug}/review`, label: "Review queue" },
      { href: `/admin/${slug}/students`, label: "Students" },
      { href: `/admin/${slug}/sras`, label: "SRAs" },
      { href: `/admin/${slug}/judges`, label: "Judges" },
      { href: `/admin/${slug}/schools`, label: "Schools" },
    ] },
    { label: "Judging & awards", tabs: [
      { href: `/admin/${slug}/judging`, label: "Judging" },
        { href: `/admin/${slug}/proctors`, label: "Proctors" },
      { href: `/admin/${slug}/awards`, label: "Awards & sponsors" },
        { href: `/admin/${slug}/sponsor-inquiries`, label: "Sponsor inquiries" },
    ] },
    { label: "Event setup", tabs: [
      { href: `/admin/${slug}/categories`, label: "Categories" },
      { href: `/admin/${slug}/settings`, label: "Dates & settings" },
      { href: `/admin/${slug}/documents`, label: "Documents" },
      { href: `/admin/${slug}/email`, label: "Email sending" },
      { href: `/admin/${slug}/admins`, label: "Administrators" },
      { href: `/admin/${slug}/activity`, label: "Activity" },
      { href: `/admin/${slug}/test-data`, label: "Test data" },
    ] },
  ];
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="font-condensed text-lg uppercase tracking-tight text-brand">
            {scope.national ? "NJSRS administrator" : "NJSRS event administrator"}
            {!chapter.published && " · Draft event settings"}
          </p>
          <h1 className="text-3xl font-bold tracking-[-0.015em]">{chapter.fullName}</h1>
        </div>
        <Link href="/competition" className="text-sm font-medium text-brand underline">
          View public NJSRS page →
        </Link>
      </div>
      <AdminTabs groups={groups} />
      <div className="mt-6">{children}</div>
    </div>
  );
}
