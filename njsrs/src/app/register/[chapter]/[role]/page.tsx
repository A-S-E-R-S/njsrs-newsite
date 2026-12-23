import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { formatDate, getChapter, isDatePastInEastern } from "@/lib/chapters";
import { getSchoolSras, getSchools, getSchoolsWithSras, getUserRegistrationInChapter } from "@/lib/registrations";
import { listCategories } from "@/lib/categories";
import { ROLE_LABELS, isRole } from "@/lib/options";
import { Alert, PageShell, TextLink } from "@/components/ui";
import StudentForm from "@/components/register/StudentForm";
import SraForm from "@/components/register/SraForm";
import JudgeForm from "@/components/register/JudgeForm";
import { EVENT_DATES } from "@/lib/event";

type Props = { params: Promise<{ chapter: string; role: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { chapter: slug, role } = await params;
  const chapter = await getChapter(slug);
  if (!chapter || !isRole(role)) return {};
  return { title: `${ROLE_LABELS[role]} registration | ${chapter.shortName}` };
}

export default async function RegisterFormPage({ params }: Props) {
  const { chapter: slug, role } = await params;
  if (!isRole(role)) notFound();
  const chapter = await getChapter(slug);
  if (!chapter || !chapter.published) notFound();

  const user = await getCurrentUser();
  const prior = user ? await getUserRegistrationInChapter(user.id, chapter.slug) : null;
  // A withdrawn registration can be replaced by registering again.
  const existing = prior?.status === "withdrawn" ? null : prior;
  const accountUser = user
    ? { firstName: user.firstName, lastName: user.lastName, email: user.email, phone: user.phone }
    : null;

  const titles = {
    student: "Register as a Student",
    sra: "Register as a Science Research Advisor",
    judge: "Register as a Judge",
  };
  const registrationDeadlineLabel = chapter.registrationDeadline ? formatDate(chapter.registrationDeadline) : EVENT_DATES.registration;
  const registrationOpen = chapter.regOpen[role] && !(role === "student" && isDatePastInEastern(chapter.registrationDeadline));
  const intros = {
    student: (
      <>
        Register to compete in the {chapter.fullName}. You must have a Science Research Advisor from your school
        registered first. Submit your account, school, and project basics now; your portal will guide you through the Statement of Outside Assistance (SOA), research paper, abstract, and applicable forms by {registrationDeadlineLabel} with no exceptions. Your SRA does not approve the initial submission, but must select your project for the school&apos;s final list of up to 15 projects.{chapter.studentFee && <> Entry fee: {chapter.studentFee}, collected through your school&apos;s SRA.</>}
      </>
    ),
    sra: <>Each school must have an SRA before its students can register for the {chapter.fullName}. Register your school first. Your school must finalize its student/project list by {registrationDeadlineLabel}; required materials are due by that date with no exceptions.</>,
    judge: <>Help evaluate student research projects at the {chapter.fullName}.</>,
  };

  let body: React.ReactNode;
  if (existing) {
    body = (
      <Alert tone="info">
        You&apos;re already registered with {chapter.shortName} as {ROLE_LABELS[existing.role].toLowerCase()}.{" "}
        <TextLink href={`/dashboard/${chapter.slug}`}>Go to your dashboard</TextLink>.
      </Alert>
    );
  } else if (!registrationOpen) {
    body = (
      <Alert tone="warning">
        {chapter.shortName} isn&apos;t accepting {ROLE_LABELS[role].toLowerCase()} registrations right now.
        {chapter.email && (
          <>
            {" "}
            Questions? Email <a className="font-medium underline" href={`mailto:${chapter.email}`}>{chapter.email}</a>.
          </>
        )}
      </Alert>
    );
  } else if (role === "student") {
    const schools = await getSchoolsWithSras(chapter.slug);
    const categories = await listCategories(chapter.slug);
    body = (
      <StudentForm
        chapterSlug={chapter.slug}
        chapterShortName={chapter.shortName}
        contactEmail={chapter.email}
        user={accountUser}
        schools={schools.map((s) => ({ id: s.id, name: s.name, town: s.town, sras: s.sras }))}
        categories={categories.map((category) => category.name)}
      />
    );
  } else if (role === "sra") {
    const schools = await getSchools(chapter.slug);
    const schoolsWithSras = await Promise.all(schools.map(async (school) => ({ ...school, sras: await getSchoolSras(school.id) })));
    body = (
      <SraForm
        chapterSlug={chapter.slug}
        chapterName={chapter.name}
        user={accountUser}
        schools={schoolsWithSras.map((s) => ({ id: s.id, name: s.name, town: s.town, sras: s.sras }))}
      />
    );
  } else {
    body = (
      <JudgeForm
        chapterSlug={chapter.slug}
        chapterShortName={chapter.shortName}
        eventDateLabel={formatDate(chapter.eventDate)}
        availabilityOptions={chapter.judgeAvailability}
        user={accountUser}
      />
    );
  }

  return (
    <PageShell eyebrow={`${chapter.shortName} registration`} title={titles[role]} intro={intros[role]}>
      {!existing && registrationOpen && (
        <Alert tone="warning">
          <strong className="font-medium">Firm deadline: {registrationDeadlineLabel}.</strong> Registration basics are due now. Your portal checklist shows the Statement of Outside Assistance (SOA) signatures and required materials due by this date. No exceptions.
        </Alert>
      )}
      {!existing && <p className="mt-4 text-sm font-light">Each person may have only one active role for this NJSRS event: student, SRA, or judge. Withdraw the current registration before applying for a different role.</p>}
      {prior?.status === "withdrawn" && registrationOpen && (
        <div className="mb-6">
          <Alert tone="info">
            You previously withdrew from {chapter.shortName}. Registering again replaces that registration.
          </Alert>
        </div>
      )}
      {body}
      {!user && !existing && (
        <p className="mt-10 border-t-2 border-brand-pale pt-6 text-sm font-light">
          Already have an NJSRS account?{" "}
          <Link
            href={`/login?next=${encodeURIComponent(`/register/${chapter.slug}/${role}`)}`}
            className="font-medium text-brand underline"
          >
            Log in
          </Link>{" "}
          to register with it.
        </p>
      )}
    </PageShell>
  );
}
