import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireVerifiedUser } from "@/lib/auth";
import { formatDate, getChapter } from "@/lib/chapters";
import { getUserRegistrationInChapter } from "@/lib/registrations";
import { ROLE_LABELS } from "@/lib/options";
import { Alert, PageShell, StatusBadge } from "@/components/ui";
import StudentDashboard from "@/components/dashboard/StudentDashboard";
import SraDashboard from "@/components/dashboard/SraDashboard";
import JudgeDashboard from "@/components/dashboard/JudgeDashboard";
import ProctorDashboard from "@/components/dashboard/ProctorDashboard";
import { getProctorForUser } from "@/lib/proctors";
import { getVolunteerForUser } from "@/lib/volunteers";
import VolunteerDashboard from "@/components/dashboard/VolunteerDashboard";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

type Props = { params: Promise<{ chapter: string }>; searchParams: Promise<{ registered?: string; q?: string }> };

export default async function ChapterDashboardPage({ params, searchParams }: Props) {
  const { chapter: slug } = await params;
  const query = await searchParams;
  const user = await requireVerifiedUser(`/dashboard/${slug}`);
  const [chapter, reg, proctor, volunteer] = await Promise.all([getChapter(slug), getUserRegistrationInChapter(user.id, slug), getProctorForUser(user.id, slug), getVolunteerForUser(user.id, slug)]);
  if (!chapter || (!reg && !proctor && !volunteer)) notFound();

  const facts = [
    chapter.eventDate && ["Event", formatDate(chapter.eventDate) + (chapter.eventDetails ? ` · ${chapter.eventDetails}` : "")],
    chapter.venue && ["Venue", chapter.venue],
    chapter.registrationDeadline && ["Registration deadline", formatDate(chapter.registrationDeadline)],
    chapter.email && ["Contact", <a key="e" className="text-brand underline" href={`mailto:${chapter.email}`}>{chapter.email}</a>],
  ].filter(Boolean) as [string, React.ReactNode][];

  return (
    <PageShell
      width="max-w-5xl"
      eyebrow={
        <Link href="/dashboard" className="hover:underline">
          Dashboard
        </Link>
      }
      title={
        <span className="flex flex-wrap items-center gap-3">
          {reg ? `${ROLE_LABELS[reg.role]} Dashboard` : volunteer ? "Fair-day Volunteer Dashboard" : "Proctor Dashboard"} {reg && <StatusBadge status={reg.role === "student" && reg.status === "pending" ? "provisional" : reg.status} />}
        </span>
      }
      intro="New Jersey Science Research Symposium"
    >
      <div className="space-y-6">
        {query.registered === "1" && reg?.role === "student" && (
          <Alert tone="success">
            <strong className="font-medium">Registration received.</strong> Your submission is saved. Review your school, project details, signatures, required files, and the exact deadlines below. You can update your project while registration is open.
          </Alert>
        )}
        {chapter.announcement && <Alert tone="info">{chapter.announcement}</Alert>}
        {facts.length > 0 && (
          <div className="grid gap-3 border-2 border-brand-pale bg-strip p-4 text-sm sm:grid-cols-2">
            {facts.map(([k, v]) => (
              <p key={k}>
                <span className="font-medium">{k}:</span> <span className="font-light">{v}</span>
              </p>
            ))}
          </div>
        )}
        {reg?.role === "student" && <StudentDashboard user={user} reg={reg} chapter={chapter} />}
        {reg?.role === "sra" && <SraDashboard user={user} reg={reg} chapter={chapter} />}
        {reg?.role === "judge" && <JudgeDashboard reg={reg} chapter={chapter} />}
        {proctor && <ProctorDashboard userId={user.id} chapter={chapter} />}
        {volunteer && <VolunteerDashboard chapter={chapter} query={query.q ?? ""} />}
      </div>
    </PageShell>
  );
}
