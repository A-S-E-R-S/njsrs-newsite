import type { Metadata } from "next";
import Link from "next/link";
import { formatDate, getPublishedChapters } from "@/lib/chapters";
import { EVENT_DATES, eventSchedule } from "@/lib/event";
import { listSpecialAwards } from "@/lib/awards";

export const metadata: Metadata = {
  title: "Competition",
  description: "How students present, defend, and improve original research at an NJSRS symposium.",
  alternates: { canonical: "/competition" },
};

const stages = [
  ["01", "Register", "Your SRA registers the school first. Then complete your project basics. Your portal guides you through the SOA, 5–20 page research report, abstract, and applicable forms by the registration deadline."],
  ["02", "Preliminary review", "Judges review the report and required materials. Only projects selected in preliminary judging present at the fair."],
  ["03", "Present", "Selected students give an 8-minute oral presentation, answer questions, and share their research at the poster session."],
  ["04", "Awards", "Category winners advance to one final round. Category, poster, special, and final awards are announced at the event."],
];

export default async function CompetitionPage() {
  const event = (await getPublishedChapters())[0];
  const schedule = eventSchedule(event?.eventSchedule);
  const specialAwards = event ? await listSpecialAwards(event.slug) : [];
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
      <p className="font-condensed text-lg uppercase tracking-tight text-brand">Competition</p>
      <h1 className="mt-2 text-[46px] font-bold leading-tight tracking-[-0.015em]">Compete at NJSRS</h1>
      <p className="mt-4 max-w-3xl text-[19px] font-light leading-[1.6]">Bring original research, explain how you did it, and get useful questions and feedback from scientists.</p>

      <section className="mt-10">
        <p className="font-condensed text-lg uppercase tracking-tight text-brand">Timeline &amp; deadlines</p>
          <p className="mt-3 border-l-4 border-amber-400 bg-amber-50 px-4 py-3 text-sm font-medium leading-[1.6]">
          By the registration deadline, complete the portal checklist: project information, signed SOA, 5–20 page research report, abstract, and applicable forms. Google Slides links are requested only from students selected for the fair.
        </p>
        <div className="mt-6 overflow-x-auto px-1 pb-4 pt-2">
          <div className="relative min-w-[640px] px-6">
            <div className="absolute left-[10%] right-[10%] top-3 h-1 bg-brand" aria-hidden="true" />
            <ol className="relative z-10 grid grid-cols-5 gap-4">
              {[
                [event?.registrationOpenDate ? formatDate(event.registrationOpenDate) || EVENT_DATES.registrationOpen : EVENT_DATES.registrationOpen, "Registration opens"],
                [event?.registrationDeadline ? formatDate(event.registrationDeadline) || EVENT_DATES.registration : EVENT_DATES.registration, "Registration deadline"],
                [event?.paymentDeadline ? formatDate(event.paymentDeadline) || EVENT_DATES.payment : EVENT_DATES.payment, "Payment deadline"],
                [event?.finalistSelectionDate ? formatDate(event.finalistSelectionDate) || EVENT_DATES.finalistSelection : EVENT_DATES.finalistSelection, "Fair participants announced"],
                [event?.eventDate ? formatDate(event.eventDate) || EVENT_DATES.fair : EVENT_DATES.fair, "Fair day"],
              ].map(([date, label]) => (
                <li key={label} className="flex flex-col items-center text-center">
                  <span className="block h-7 min-h-7 w-7 min-w-7 shrink-0 rounded-full border-4 border-white bg-brand shadow-[0_0_0_2px_var(--brand)]" aria-hidden="true" />
                  <time className="mt-4 text-sm font-bold leading-tight text-brand">{date}</time>
                  <span className="mt-1 max-w-[140px] text-xs font-medium leading-[1.35] text-ink-soft">{label}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="mt-12 border-2 border-brand-pale bg-strip px-6 py-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold tracking-[-0.015em]">Rules &amp; eligibility</h2>
          <a href="/njsrsrules.pdf" target="_blank" rel="noreferrer" className="font-medium text-brand underline">Read the full rules</a>
        </div>
        <div className="mt-5 grid gap-x-8 gap-y-2 text-sm font-light leading-[1.6] sm:grid-cols-2">
          <p><strong className="font-medium">Eligibility:</strong> New Jersey residents enrolled in a New Jersey high school</p>
          <p><strong className="font-medium">Projects:</strong> Individual or team projects of no more than two students</p>
          <p><strong className="font-medium">Research:</strong> Original experimental, computational, engineering, or theoretical work</p>
          <p><strong className="font-medium">After initial registration:</strong> Complete the portal checklist with the 5–20 page report, abstract, signed SOA, and applicable forms</p>
          <p><strong className="font-medium">After selection:</strong> Google Slides link due {event?.presentationDeadline ? `by ${formatDate(event.presentationDeadline)}` : "by the configured presentation deadline"}</p>
          <p><strong className="font-medium">Entry fee:</strong> {event?.studentFee || "$30 per student"}; collected by the SRA and nonrefundable</p>
          <p><strong className="font-medium">Safety:</strong> Required approvals and documentation depend on the research conditions</p>
          <p><strong className="font-medium">School limit:</strong> Each high school may enter up to 15 projects</p>
        </div>
      </section>

      <section className="mt-12">
        <p className="font-condensed text-lg uppercase tracking-tight text-brand">Event-day schedule</p>
        <div className="mt-4 divide-y-2 divide-brand-pale border-y-2 border-brand-pale">
          {schedule.map(({ time, title, description }) => (
            <div key={`${time}-${title}`} className="grid gap-2 py-4 sm:grid-cols-[130px_1fr_auto] sm:items-center">
              <p className="font-condensed text-lg font-medium text-brand">{time}</p>
              <div>
                <h3 className="font-bold">{title}</h3>
                <p className="mt-1 text-sm font-light leading-[1.5]">{description}</p>
              </div>
            </div>
          ))}
        </div>
        {event?.specialAwards && <p className="mt-4 text-sm font-light"><strong className="font-medium">Special awards:</strong> {event.specialAwards}</p>}
      </section>

      {specialAwards.length > 0 && (
        <section className="mt-12">
          <p className="font-condensed text-lg uppercase tracking-tight text-brand">Special awards</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {specialAwards.filter((award) => award.active).map((award) => (
              <div key={award.id} className="border-2 border-brand-pale p-5">
                <h2 className="font-bold">{award.name}</h2>
                {award.donor && <p className="mt-1 text-sm font-medium text-brand">Presented by {award.donor}</p>}
                {award.description && <p className="mt-2 text-sm font-light leading-[1.6]">{award.description}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8 border-l-4 border-brand bg-strip px-5 py-5">
        <h2 className="text-2xl font-bold tracking-[-0.015em]">A conference-style research event</h2>
        <p className="mt-3 font-light leading-[1.7]">NJSRS is a presentation and evaluation venue, similar to a scientific conference. We do not design, fund, supervise, or approve a student&apos;s research. Students, parents or guardians, advisors, schools, and research institutions remain responsible for the work and the approvals it requires.</p>
        <p className="mt-3 font-light leading-[1.7]">NJSRS does not replace the school, mentor, IRB, review committee, or other body responsible for safe and ethical research. The registration checklist shows only the forms relevant to the conditions you select.</p>
        <a href="/njsrsrules.pdf" target="_blank" rel="noreferrer" className="mt-4 inline-block font-medium text-brand underline">Read the research and display rules</a>
      </section>

      <h2 className="mt-14 text-2xl font-bold tracking-[-0.015em]">The competition journey</h2>
      <div className="mt-5 divide-y-2 divide-brand-pale border-y-2 border-brand-pale">
        {stages.map(([number, title, body]) => (
          <div key={number} className="grid gap-2 py-5 sm:grid-cols-[64px_150px_1fr] sm:items-start">
            <p className="font-condensed text-2xl text-brand">{number}</p>
            <h3 className="font-condensed text-xl uppercase tracking-tight text-brand">{title}</h3>
            <p className="font-light leading-[1.7]">{body}</p>
          </div>
        ))}
      </div>

      <section id="feedback" className="mt-14 border-l-4 border-brand pl-5">
        <h2 className="text-2xl font-bold tracking-[-0.015em]">More than a ranking</h2>
        <p className="mt-3 font-light leading-[1.7]">Oral and poster judges score independently, so your project gets more than one review. After the symposium, we aim to combine their comments into feedback you can use.</p>
        <p className="mt-3 border-y-2 border-brand py-4 text-center font-condensed text-xl uppercase tracking-wide text-brand">Submit → present → get feedback → improve → defend again</p>
      </section>

      <h2 className="mt-14 text-2xl font-bold tracking-[-0.015em]">Register for NJSRS</h2>
      <p className="mt-3 font-light leading-[1.6]">Registration details and eligibility information are provided through the NJSRS registration portal.</p>
      <div className="mt-4 divide-y divide-brand-pale border-y border-brand-pale">
        {event ? (
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <span>NJSRS</span>
            {event.regOpen.student ? <Link className="font-medium text-brand underline" href={`/register/${event.slug}/student`}>Register</Link> : <span className="text-sm font-light">Registration opening soon</span>}
          </div>
        ) : <p className="py-4 font-light">Registration opening soon.</p>}
      </div>
      <div className="mt-8 flex flex-wrap gap-4">
        <Link href="/register" className="bg-brand px-[22px] py-[12px] font-condensed text-[22px] uppercase tracking-tight text-white transition hover:bg-brand-dark">Register for NJSRS</Link>
        <Link href="/judging" className="border-2 border-brand px-[22px] py-[12px] font-condensed text-[22px] uppercase tracking-tight text-brand transition hover:bg-brand hover:text-white">See how judging works</Link>
      </div>
    </div>
  );
}
