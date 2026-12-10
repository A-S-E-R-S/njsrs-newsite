export const EVENT_DATES = {
  registrationOpen: "February 1",
  registration: "March 1",
  internalReview: "February 15",
  payment: "March 22",
  finalistSelection: "March 15",
  fair: "April 10",
} as const;

export const EVENT_DEFAULT_ISO = {
  registrationOpen: "2026-02-01",
  registration: "2026-03-01",
  internalReview: "2026-02-15",
  payment: "2026-03-22",
  finalistSelection: "2026-03-15",
  fair: "2026-04-10",
} as const;

export const SCHOOL_PROJECT_LIMIT = 15;

export type ScheduleItem = { time: string; title: string; description: string };

export const DEFAULT_EVENT_SCHEDULE: ScheduleItem[] = [
  { time: "8:30–11:00 AM", title: "Category judging", description: "Oral presentations in assigned categories." },
  { time: "11:00 AM–12:00 PM", title: "Lunch", description: "Break for participants, judges, and volunteers." },
  { time: "12:00–2:30 PM", title: "Finals", description: "Category finalists present for final evaluation." },
  { time: "2:45–4:45 PM", title: "Poster session", description: "Category poster session and special-award judging." },
  { time: "5:00–5:30 PM", title: "Awards", description: "Celebrate student research and announce awards." },
];

export function eventSchedule(value: string | null | undefined): ScheduleItem[] {
  if (!value) return DEFAULT_EVENT_SCHEDULE;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_EVENT_SCHEDULE;
    const items = parsed.filter((item): item is ScheduleItem => !!item && typeof item === "object" && typeof (item as ScheduleItem).time === "string" && typeof (item as ScheduleItem).title === "string" && typeof (item as ScheduleItem).description === "string");
    return items.length ? items.slice(0, 12) : DEFAULT_EVENT_SCHEDULE;
  } catch {
    return DEFAULT_EVENT_SCHEDULE;
  }
}
