import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { formatDate, getPublishedChapters, type Chapter } from "@/lib/chapters";
import { getSponsors } from "@/lib/sponsors";
import { EVENT_DATES } from "@/lib/event";
import HeroCarousel from "@/components/HeroCarousel";

export const metadata: Metadata = {
  title: { absolute: "NJSRS | High School Research Symposium" },
  description:
    "NJSRS is a student-led research symposium where high school students present original work, answer questions from scientists, and receive detailed feedback.",
  alternates: { canonical: "/" },
};

export default async function Home() {
  let event: Chapter | null = null;
  try {
    event = (await getPublishedChapters())[0] ?? null;
  } catch {
    // Keep the public homepage available while the event database is being initialized.
  }
  const sponsors = event ? await getSponsors(event.slug) : [];
  const timeline = [
    [event?.registrationOpenDate ? formatDate(event.registrationOpenDate) || EVENT_DATES.registrationOpen : EVENT_DATES.registrationOpen, "Registration opens"],
    [event?.registrationDeadline ? formatDate(event.registrationDeadline) || EVENT_DATES.registration : EVENT_DATES.registration, "Registration deadline"],
    [event?.paymentDeadline ? formatDate(event.paymentDeadline) || EVENT_DATES.payment : EVENT_DATES.payment, "Payment deadline"],
    [event?.finalistSelectionDate ? formatDate(event.finalistSelectionDate) || EVENT_DATES.finalistSelection : EVENT_DATES.finalistSelection, "Fair participants announced"],
    [event?.eventDate ? formatDate(event.eventDate) || EVENT_DATES.fair : EVENT_DATES.fair, "Event day"],
  ];

  return (
    <>
      {/* Hero */}
      <section className="grid items-center gap-16 bg-white px-[56px] pb-[90px] pt-[70px] lg:grid-cols-2">
        {/* Image column: blue square offset behind the photo */}
        <div className="relative pl-6 pt-6 sm:pl-12 sm:pt-12">
          <div className="absolute left-0 top-0 h-48 w-48 bg-brand sm:h-80 sm:w-80" aria-hidden />
          <HeroCarousel />
        </div>

        {/* Text column */}
        <div className="max-w-[560px]">
          <h1 className="mb-[30px] text-[46px] font-bold leading-[1.1] tracking-[-0.015em] [text-wrap:balance]">
            Bring your research to a room of scientists.
          </h1>
          <p className="mb-[26px] text-[19px] font-light leading-[1.6] text-ink-soft [text-wrap:pretty]">
            NJSRS is a student-led symposium for high school researchers. Submit a
            5–20 page research report, present selected projects in an oral session
            and poster session, and get thoughtful questions from scientists and engineers.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/competition"
              className="inline-flex min-h-12 items-center justify-center bg-brand px-6 font-condensed text-[20px] uppercase tracking-[0.02em] text-white transition hover:bg-brand-dark"
            >
              Compete at NJSRS
            </Link>
            <Link
              href="/register/judge"
              className="inline-flex min-h-12 items-center justify-center border-2 border-brand px-6 font-condensed text-[20px] uppercase tracking-[0.02em] text-brand transition hover:bg-brand-pale"
            >
              Become a judge
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-12 items-center justify-center border-2 border-brand-pale px-6 font-condensed text-[20px] uppercase tracking-[0.02em] text-foreground transition hover:border-brand hover:text-brand"
            >
              Register
            </Link>
          </div>
          {/*<a
            href="https://discord.gg/ZTDKEAS2hB"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-block text-sm font-medium text-brand underline hover:text-brand-dark"
          >
            Join the NJSRS community on Discord →
          </a>*/}
        </div>
      </section>

      {/* Blue section header */}
      <section className="bg-brand text-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <p className="font-condensed text-lg uppercase tracking-[0.08em] text-brand-pale">NJSRS at a glance</p>
          <div className="mt-6 px-1 pb-2 pt-2 sm:hidden">
            <ol className="relative ml-3 border-l-2 border-white/50 pl-7">
              {timeline.map(([date, label], index) => (
                <li key={label} className={`relative ${index === timeline.length - 1 ? "pb-1" : "pb-7"}`}>
                  <span className="absolute -left-[42px] top-0 block h-7 w-7 rounded-full border-4 border-brand bg-white shadow-[0_0_0_2px_white]" aria-hidden="true" />
                  <time className="block text-base font-bold leading-tight text-white">{date}</time>
                  <span className="mt-1 block text-sm font-medium leading-[1.35] text-brand-pale">{label}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="mt-6 hidden overflow-x-auto px-1 pb-4 pt-2 sm:block">
            <div className="relative min-w-[640px] px-6">
              <div className="absolute left-[10%] right-[10%] top-3 h-1 bg-white/50" aria-hidden="true" />
              <ol className="relative z-10 grid grid-cols-5 gap-4">
                {timeline.map(([date, label]) => (
                  <li key={label} className="flex flex-col items-center text-center">
                    <span className="block h-7 min-h-7 w-7 min-w-7 shrink-0 rounded-full border-4 border-brand bg-white shadow-[0_0_0_2px_white]" aria-hidden="true" />
                    <time className="mt-4 text-sm font-bold leading-tight text-white">{date}</time>
                    <span className="mt-1 max-w-[140px] text-xs font-medium leading-[1.35] text-brand-pale">{label}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <p className="mt-2 text-sm text-brand-pale">Venue: Millburn High School · 462 Millburn Ave, Millburn, NJ 07041</p>
        </div>
      </section>

      <section className="border-y border-strip-border bg-strip">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <p className="font-condensed text-lg uppercase tracking-tight text-brand">Description of the event</p>
          <h2 className="mt-2 max-w-3xl text-3xl font-bold tracking-[-0.015em]">Present your work, answer questions, leave with a plan.</h2>
          <p className="mt-4 max-w-3xl text-[19px] font-light leading-[1.6]">Students submit a 5–20 page research report for preliminary review. Selected students present in an oral category round, one final round, and a poster session at Millburn High School.</p>
          <Link href="/competition" className="mt-7 inline-flex min-h-12 items-center justify-center bg-brand px-6 font-condensed text-[20px] uppercase tracking-[0.02em] text-white transition hover:bg-brand-dark">Explore the competition</Link>
        </div>
      </section>

      {/* Temporarily hidden while Nationals is paused for this year.
      <section className="bg-strip">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_auto]">
          <div>
            <p className="font-condensed text-lg uppercase tracking-tight text-brand">New for 2027</p>
            <h2 className="mt-2 text-3xl font-bold tracking-[-0.015em]">Regional NJSRS → National NJSRS</h2>
            <p className="mt-4 max-w-2xl text-[19px] font-light leading-[1.6]">We are planning our first National Symposium. Regional finalists will have time to respond to feedback, strengthen their work, and defend it in front of a national panel.</p>
          </div>
          <Link href="/national-symposium" className="whitespace-nowrap bg-brand px-[22px] py-[12px] font-condensed text-[22px] uppercase tracking-tight text-white transition hover:bg-brand-dark">Explore Nationals</Link>
        </div>
      </section>
      */}

      {/* What is NJSRS */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <p className="font-condensed text-lg uppercase tracking-tight text-brand">
          What we do
        </p>
          <h2 className="mt-2 text-3xl font-bold tracking-[-0.015em]">One event, rigorous standards</h2>
          <div className="mt-6 space-y-5 text-[19px] font-light leading-[1.6]">
            <p>NJSRS is a full-day research symposium with oral presentations, posters, questions, and awards. The event follows clear standards for judging, research integrity, and presentation.</p>
            <p>Students organize NJSRS and invite scientists, engineers, faculty, and other STEM professionals to judge. The result is a focused competition built around useful feedback. <Link href="/about" className="font-medium text-brand underline">Learn more about us</Link>.</p>
          </div>
      </section>

      <section className="border-y border-strip-border bg-strip">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-condensed text-lg uppercase tracking-tight text-brand">Our sponsors</p>
              <h2 className="mt-2 text-3xl font-bold tracking-[-0.015em]">Support that helps student research happen.</h2>
            </div>
            <Link href="/donate" className="font-medium text-brand underline hover:text-brand-dark">See sponsorship opportunities</Link>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {sponsors.map((sponsor) => (
              <div key={sponsor.name} className="flex min-h-40 flex-col items-center justify-between border-2 border-brand-pale bg-white p-5 text-center">
                <p className="font-condensed text-xs uppercase tracking-[0.08em] text-brand">{sponsor.tier}</p>
                {sponsor.logo ? (
                  <Image src={sponsor.logo} alt={sponsor.name} width={220} height={100} className="h-16 w-full object-contain" />
                ) : <p className="text-sm font-medium">{sponsor.name}</p>}
                <p className="text-xs font-light text-ink-soft">{sponsor.name}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Donate CTA */}
      <section className="bg-brand text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6">
          <h2 className="text-3xl font-bold tracking-[-0.015em]">
            Support student research
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-[19px] font-light leading-[1.6] text-brand-pale">
            Donations and sponsorships cover event logistics, printing, display
            materials, and student awards. Sponsors are recognized on our website, at
            events, and on merchandise.
          </p>
          <Link
            href="/donate"
            className="mt-8 inline-block border-2 border-white px-[22px] py-[12px] font-condensed text-[22px] uppercase tracking-[0.02em] transition hover:border-brand-pale hover:text-brand-pale"
          >
            Become a Sponsor
          </Link>
        </div>
      </section>

      <section className="border-t-[10px] border-brand-pale bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <p className="font-condensed text-lg uppercase tracking-tight text-brand">Venue</p>
          <div className="mt-2 grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
            <div>
              <h2 className="text-3xl font-bold tracking-[-0.015em]">Millburn High School</h2>
              <p className="mt-4 text-[19px] font-light leading-[1.6]">462 Millburn Ave<br />Millburn, NJ 07041</p>
              <p className="mt-4 text-sm font-light leading-[1.6] text-ink-soft">Event-day check-in, oral presentations, finals, poster session, and awards will all take place at the school.</p>
            </div>
            <div className="overflow-hidden border-2 border-brand-pale bg-strip">
              <iframe
                title="Map of Millburn High School"
                src="https://www.google.com/maps?q=Millburn+High+School,+462+Millburn+Ave,+Millburn,+NJ+07041&output=embed"
                className="h-[320px] w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
