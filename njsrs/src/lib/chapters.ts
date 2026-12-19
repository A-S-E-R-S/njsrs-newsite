import "server-only";
import { cache } from "react";
import { all, first, parseJSON } from "@/lib/db";

export type ChapterRow = {
  slug: string;
  subdomain: string | null;
  name: string;
  short_name: string;
  full_name: string;
  description: string;
  about: string;
  local_rules: string;
  photos: string;
  categories: string;
  announcement: string;
  site: string | null;
  contact_email: string | null;
  venue: string | null;
  founded: string | null;
  event_date: string | null;
  event_details: string;
  registration_deadline: string | null;
  registration_open_date: string | null;
  preliminary_judging_start: string | null;
  preliminary_judging_end: string | null;
  payment_deadline: string | null;
  internal_review_deadline: string | null;
  finalist_selection_date: string | null;
  presentation_deadline: string | null;
  event_schedule: string | null;
  special_awards: string | null;
  student_fee: string;
  student_reg_open: number;
  sra_reg_open: number;
  judge_reg_open: number;
  judge_availability: string;
  published: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
  finalists_revealed: number;
  finalists_revealed_at: string | null;
};

export type ChapterPhoto = { src: string; caption: string };

export type Chapter = {
  slug: string;
  subdomain: string | null;
  name: string;
  shortName: string;
  fullName: string;
  description: string;
  about: string;
  localRules: string;
  photos: ChapterPhoto[];
  categories: string[];
  announcement: string;
  site: string | null;
  email: string | null;
  venue: string | null;
  founded: string | null;
  eventDate: string | null;
  eventDetails: string;
  registrationDeadline: string | null;
  registrationOpenDate: string | null;
  preliminaryJudgingStart: string | null;
  preliminaryJudgingEnd: string | null;
  paymentDeadline: string | null;
  internalReviewDeadline: string | null;
  finalistSelectionDate: string | null;
  presentationDeadline: string | null;
  eventSchedule: string | null;
  specialAwards: string | null;
  studentFee: string;
  regOpen: { student: boolean; sra: boolean; judge: boolean };
  judgeAvailability: string[];
  published: boolean;
  sortOrder: number;
  finalistsRevealed: boolean;
  finalistsRevealedAt: string | null;
};

export function toChapter(r: ChapterRow): Chapter {
  return {
    slug: r.slug,
    subdomain: r.subdomain,
    name: r.name,
    shortName: r.short_name,
    fullName: r.full_name,
    description: r.description,
    about: r.about,
    localRules: r.local_rules,
    photos: parseJSON<ChapterPhoto[]>(r.photos, []).filter(
      (photo) => !!photo && typeof photo.src === "string" && typeof photo.caption === "string"
    ),
    categories: parseJSON<string[]>(r.categories, []).filter((category) => typeof category === "string" && category.trim()).length
      ? parseJSON<string[]>(r.categories, []).filter((category) => typeof category === "string" && category.trim())
      : [
          "Healthcare / Disease",
          "Environmental Sustainability / Climate",
          "Energy Systems",
          "Agriculture / Food Systems",
          "Infrastructure / Engineering Systems",
          "Accessibility / Assistive Technology",
          "Education",
          "Public Safety / Cybersecurity",
          "Other",
        ],
    announcement: r.announcement,
    site: r.site,
    email: r.contact_email,
    venue: r.venue,
    founded: r.founded,
    eventDate: r.event_date,
    eventDetails: r.event_details,
    registrationDeadline: r.registration_deadline,
    registrationOpenDate: r.registration_open_date,
    preliminaryJudgingStart: r.preliminary_judging_start,
    preliminaryJudgingEnd: r.preliminary_judging_end,
    paymentDeadline: r.payment_deadline,
    internalReviewDeadline: r.internal_review_deadline,
    finalistSelectionDate: r.finalist_selection_date,
    presentationDeadline: r.presentation_deadline,
    eventSchedule: r.event_schedule,
    specialAwards: r.special_awards,
    studentFee: r.student_fee,
    regOpen: {
      student: !!r.student_reg_open,
      sra: !!r.sra_reg_open,
      judge: !!r.judge_reg_open,
    },
    judgeAvailability: parseJSON<string[]>(r.judge_availability, []),
    published: !!r.published,
    sortOrder: r.sort_order,
    finalistsRevealed: !!r.finalists_revealed,
    finalistsRevealedAt: r.finalists_revealed_at,
  };
}

const ORDER = "ORDER BY sort_order, name";

/** Published chapters, for public pages. */
export const getPublishedChapters = cache(async (): Promise<Chapter[]> => {
  const rows = await all<ChapterRow>(`SELECT * FROM chapters WHERE published = 1 ${ORDER}`);
  return rows.map(toChapter);
});

/** Every chapter including drafts, for admin pages. */
export const getAllChapters = cache(async (): Promise<Chapter[]> => {
  const rows = await all<ChapterRow>(`SELECT * FROM chapters ${ORDER}`);
  return rows.map(toChapter);
});

export const getChapter = cache(async (slug: string): Promise<Chapter | null> => {
  const row = await first<ChapterRow>("SELECT * FROM chapters WHERE slug = ?", slug);
  return row ? toChapter(row) : null;
});

export async function getChapterBySubdomain(subdomain: string): Promise<Chapter | null> {
  const row = await first<ChapterRow>("SELECT * FROM chapters WHERE subdomain = ?", subdomain);
  return row ? toChapter(row) : null;
}

/** Splits admin-entered long text into paragraphs on blank lines. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Whether an ISO event date is today in the event's local Eastern time. */
export function isEventDateToday(iso: string | null): boolean {
  if (!iso) return false;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const today = `${values.year}-${values.month}-${values.day}`;
  return today === iso;
}

/** Whether an ISO date has passed in Eastern Time, after the full calendar day ends. */
export function isDatePastInEastern(iso: string | null): boolean {
  if (!iso) return false;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}` > iso;
}
