export const EVENT_DATES = {
  registrationOpen: "December 4",
  registration: "March 1",
  internalReview: "February 15",
  payment: "March 22",
  finalistSelection: "March 29",
  fair: "April 10",
} as const;

export const EVENT_DEFAULT_ISO = {
  registrationOpen: "2026-12-04",
  registration: "2027-03-01",
  internalReview: "2027-02-15",
  payment: "2027-03-22",
  finalistSelection: "2027-03-29",
  fair: "2027-04-10",
} as const;

export const SCHOOL_PROJECT_LIMIT = 15;

export type ScheduleItem = { time: string; title: string; description: string };

export const DEFAULT_EVENT_SCHEDULE: ScheduleItem[] = [
  { time: "8:00–8:30 AM", title: "Check-in and set-up", description: "Participants and judges check in and prepare for the day." },
  { time: "8:30–11:00 AM", title: "Oral category judging", description: "Category presentations in assigned classrooms." },
  { time: "11:00 AM–12:00 PM", title: "Lunch", description: "Break for participants, judges, and volunteers." },
  { time: "12:00–2:00 PM", title: "Final round", description: "Category winners present in the auditorium for final evaluation." },
  { time: "2:15–4:30 PM", title: "Poster session", description: "Poster presentations and special-award judging." },
  { time: "5:00–6:00 PM", title: "Awards and closing remarks", description: "Celebrate student research and announce awards." },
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
