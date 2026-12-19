import { formatDate } from "@/lib/chapters";

type Deadline = { label: string; date: string; detail: string };

export default function DeadlineNotice({ deadlines }: { deadlines: Deadline[] }) {
  const easternToday = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const now = new Date(`${easternToday}T00:00:00Z`);
  const upcoming = deadlines
    .map((deadline) => ({
      ...deadline,
      days: Math.round((new Date(`${deadline.date}T00:00:00Z`).getTime() - now.getTime()) / 86400000),
    }))
    .filter((deadline) => deadline.days >= 0 && deadline.days <= 30)
    .sort((a, b) => a.days - b.days);
  const next = upcoming[0];

  return (
    <section className={`border-4 px-5 py-5 ${next ? "border-amber-400 bg-amber-50" : "border-brand-pale bg-strip"}`}>
      <p className="font-condensed text-lg uppercase tracking-wide text-brand">Important deadlines</p>
      {next ? (
        <>
          <h2 className="mt-1 text-2xl font-bold">{next.label} is {next.days === 0 ? "today" : `in ${next.days} day${next.days === 1 ? "" : "s"}`}</h2>
          <p className="mt-1 text-sm font-medium">{formatDate(next.date)} · {next.detail}</p>
        </>
      ) : (
        <p className="mt-1 text-sm font-medium">No deadline is due within the next 30 days.</p>
      )}
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        {deadlines.map((deadline) => (
          <div key={deadline.label} className="flex justify-between gap-4 border-t border-brand-pale pt-2">
            <span>{deadline.label}</span>
            <strong className="font-medium">{formatDate(deadline.date)}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}
