import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Judging",
  description: "How NJSRS evaluates student research with multiple reviewers, structured feedback, and measurable judging practices.",
  alternates: { canonical: "/judging" },
};

const evaluation = [
  ["Preliminary review", "Judges review each 5–20 page research report and required materials before fair participants are selected."],
  ["Oral presentation", "Selected students give an 8-minute presentation, followed by judge and audience questions in the category round."],
  ["Poster session", "A separate panel examines the methods, figures, results, and claims during the afternoon poster session."],
];

const safeguards = [
  "Multiple judges",
  "Expertise-aware assignments",
  "Separate oral and poster panels",
  "Independent scoring before discussion",
  "Conflict screening",
  "Review of large score differences",
];

export default function JudgingPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
      <p className="font-condensed text-lg uppercase tracking-tight text-brand">Judging</p>
      <h1 className="mt-2 text-[46px] font-bold leading-tight tracking-[-0.015em]">How We Judge</h1>
      <p className="mt-4 max-w-3xl text-[19px] font-light leading-[1.6]">A good judge should understand the project, ask useful questions, and explain the score. Our process gives judges time to do that and gives students feedback they can use.</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <a href="#judge-registration" className="inline-block bg-brand px-6 py-3 font-condensed text-[22px] uppercase tracking-tight text-white transition hover:bg-brand-dark">Register as a judge</a>
        <a href="/judgingrubric.pdf" target="_blank" rel="noreferrer" className="inline-block border-2 border-brand px-6 py-3 font-condensed text-[22px] uppercase tracking-tight text-brand transition hover:bg-brand hover:text-white">View Judging Rubric</a>
      </div>

      <section className="mt-12 border-l-4 border-brand bg-strip px-5 py-5">
        <h2 className="text-2xl font-bold tracking-[-0.015em]">What we keep in mind</h2>
        <p className="mt-3 font-light leading-[1.7]">Research on expert scoring shows that first impressions, differences in judge severity, and panel discussion can all affect an evaluation. We account for those problems, while recognizing that no judging process removes them completely.</p>
        <p className="mt-3 font-light leading-[1.7]">Independent panels and statistical review make results more consistent when the judging design and data support it. They do not make a winner objectively correct, replace scientific judgment, or eliminate the need for careful review.</p>
      </section>

      <h2 className="mt-14 text-2xl font-bold tracking-[-0.015em]">One project, several views</h2>
      <div className="mt-5 divide-y-2 divide-brand-pale border-y-2 border-brand-pale">
        {evaluation.map(([title, body], index) => (
          <div key={title} className="grid gap-2 py-5 sm:grid-cols-[64px_180px_1fr]">
            <p className="font-condensed text-2xl text-brand">0{index + 1}</p>
            <h3 className="font-condensed text-xl uppercase tracking-tight text-brand">{title}</h3>
            <p className="font-light leading-[1.7]">{body}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 font-light leading-[1.7]">Oral and poster judges score independently before seeing the other group&apos;s evaluations.</p>

      <h2 className="mt-14 text-2xl font-bold tracking-[-0.015em]">Scoring rubric</h2>
      <p className="mt-3 font-light leading-[1.7]">Judges use a ten-part rubric adapted from the <a href="https://www.jshs.org/" target="_blank" rel="noreferrer" className="font-medium text-brand underline">Junior Science and Humanities Symposium (JSHS)</a> oral judging rubric. Each criterion receives a 1–5 rating, and the published point weight is applied to produce a 100-point total.</p>
      <div className="mt-5 divide-y-2 divide-brand-pale border-y-2 border-brand-pale">
        {[
          ["Identification of the research problem", "Clearly state the problem, explain its significance, and show understanding of existing knowledge.", "5 points"],
          ["Scientific thought", "Present relevant information and data with thoughtful, in-depth analysis.", "5 points"],
          ["Creativity and originality", "Show the student’s individual contribution to the project.", "5 points"],
          ["Acknowledgements", "Credit major assistance and explain how others helped.", "5 points"],
          ["Research design", "Explain a reproducible design; identify controls and variables, or explain the relationship between an engineering/computing design and its tested end product.", "15 points"],
          ["Methods", "Describe materials, questions or hypotheses, study design, statistical procedures when used, and the steps taken.", "15 points"],
          ["Results", "Summarize results, analyze trends, and present data clearly in figures or tables when appropriate.", "15 points"],
          ["Discussion and conclusions", "Connect conclusions to the problem and results, discuss significance and limitations, and identify implications.", "15 points"],
          ["References", "Use significant, relevant, published sources and list them clearly.", "5 points"],
          ["Communication", "Explain the work to judges and non-specialists, define terms, avoid unnecessary jargon, and answer questions thoughtfully.", "15 points"],
        ].map(([title, body, points], index) => (
          <div key={title} className="grid gap-2 py-4 sm:grid-cols-[40px_230px_1fr]">
            <p className="font-condensed text-xl text-brand">0{index + 1}</p>
            <div><h3 className="font-medium">{title}</h3><p className="mt-1 text-xs font-medium uppercase tracking-wide text-brand">{points}</p></div>
            <p className="font-light leading-[1.7]">{body}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm font-light leading-[1.6]">The complete source rubric is available above. NJSRS credits the Junior Science and Humanities Symposium (JSHS) for the rubric framework used in this judging guide.</p>

      <h2 className="mt-14 text-2xl font-bold tracking-[-0.015em]">What matters</h2>
      <p className="mt-3 font-light leading-[1.7]">Judges focus on scientific quality, evidence, original contribution, and the student&apos;s understanding of the work. They ask what the student actually contributed and whether the conclusion follows from the evidence.</p>
      <p className="mt-3 font-light leading-[1.7]">Large datasets, expensive equipment, polished graphics, and mentor prestige do not earn points by themselves.</p>

      <h2 className="mt-14 text-2xl font-bold tracking-[-0.015em]">Questions and feedback</h2>
      <p className="mt-3 font-light leading-[1.7]">The strongest questions usually come from a student&apos;s previous answer. Judges are trained to follow claims into the figures, methods, and results instead of relying only on a prepared script.</p>
      <p className="mt-3 font-light leading-[1.7]">After judging, students should receive a clear strength, limitation, alternative explanation, possible next analysis or experiment, and question worth pursuing.</p>

      <h2 className="mt-14 text-2xl font-bold tracking-[-0.015em]">How scores are reviewed</h2>
      <p className="mt-3 font-light leading-[1.7]">Judges score independently using the same rubric. NJSRS reviews the score pattern, comments, conflicts, and unusually large differences so results stay as consistent and fair as possible.</p>
      <details className="mt-5 border border-brand-pale p-5">
        <summary className="cursor-pointer font-medium text-brand">Technical details</summary>
        <div className="mt-4 space-y-3 font-light leading-[1.7]">
          <p>Statistical summaries can support review when enough connected assignments are available. They do not replace scientific judgment or automatically determine winners.</p>
          <p>Large differences may trigger review of judge comments, research concerns, or specific scientific questions. Ties are handled through the assigned judging panel rather than an administrator choosing a winner.</p>
        </div>
      </details>

      <h2 className="mt-14 text-2xl font-bold tracking-[-0.015em]">The safeguards</h2>
      <ul className="mt-5 grid gap-2 sm:grid-cols-2">
        {safeguards.map((item) => <li key={item} className="border border-brand-pale px-4 py-3 text-sm font-light">{item}</li>)}
      </ul>
      <p className="mt-4 font-light leading-[1.7]">Judges receive guidance on evidence, student contribution, limitations, conflicts, and productive discussion. Judges may discuss presentations to produce a final ranking. NJSRS records one 1st, 2nd, and 3rd place in each category and final round; ties are not awarded.</p>

      <section className="mt-10 border-2 border-brand-pale px-5 py-5">
        <h2 className="text-2xl font-bold tracking-[-0.015em]">Judge eligibility and conflicts of interest</h2>
        <div className="mt-3 space-y-3 font-light leading-[1.7]">
          <p>Parents and legal guardians may not judge at a symposium where their student is competing. A student&apos;s current research mentor, advisor, principal investigator, direct supervisor, or anyone who substantially supervised or contributed to the project may not judge at that symposium.</p>
          <p>Other relationships that could reasonably affect impartiality must be disclosed before judging. This includes teachers, former research mentors, collaborators, relatives, close family friends, and other personal, academic, or professional relationships. Judges with a conflict may not evaluate, score, rank, or deliberate on the affected student&apos;s project.</p>
          <p>All prospective NJSRS judges undergo <strong className="font-medium">identity, qualification, conflict-of-interest, and background screening</strong> before approval. NJSRS may verify credentials, review disclosed and independently identified conflicts, and conduct appropriate background checks. Judges may be reassigned or deemed ineligible when a safety, integrity, qualification, or conflict concern is identified.</p>
        </div>
      </section>

      <section className="mt-14 border-2 border-brand-pale bg-strip px-6 py-7">
        <p className="font-condensed text-lg uppercase tracking-tight text-brand">Top awards</p>
        <h2 className="mt-1 text-2xl font-bold tracking-[-0.015em]">The cross-category final</h2>
        <p className="mt-3 font-light leading-[1.7]">The 1st-place project from each oral category advances to one final round in the auditorium. Finalists give another 8-minute presentation followed by judge questions. The final panel ranks the grand-prize winners.</p>
      </section>

      <section id="judge-registration" className="mt-14 border-2 border-dashed border-brand p-7">
        <h2 className="text-2xl font-bold tracking-[-0.015em]">Register as an NJSRS judge</h2>
        <p className="mt-3 font-light leading-[1.7]">We bring together scientists, engineers, faculty, graduate researchers, and other qualified STEM professionals to judge NJSRS. Judges register through the NJSRS event and receive assignments based on their expertise.</p>
        <Link href="/register/judge" className="mt-5 inline-block bg-brand px-6 py-3 font-medium text-white transition hover:bg-brand-dark">Register as a judge</Link>
      </section>
      <div className="mt-8"><Link href="/about" className="font-medium text-brand underline">Questions? Learn more about NJSRS</Link></div>
    </div>
  );
}
