"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import FormField from "@/components/FormField";
import SubmitButton from "@/components/SubmitButton";
import AccountFields, { type AccountUser } from "@/components/register/AccountFields";
import ProjectFields from "@/components/register/ProjectFields";
import { Alert, Input, Select } from "@/components/ui";
import { registerStudentAction } from "@/app/actions/register";
import { GRADES, SHIRT_SIZES } from "@/lib/options";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-5 border-t-2 border-brand-pale pt-6"><h2 className="font-condensed text-xl uppercase tracking-tight text-brand">{title}</h2>{children}</section>;
}

export default function StudentForm({ chapterSlug, chapterShortName, contactEmail, user, schools, categories }: {
  chapterSlug: string; chapterShortName: string; contactEmail: string | null; user: AccountUser;
  schools: { id: string; name: string; town: string; sras: { registration_id: string; first_name: string; last_name: string; title: string; status: string }[] }[]; categories: string[];
}) {
  const [isTeam, setIsTeam] = useState(false);
  const [schoolId, setSchoolId] = useState("");
  const [sraRegistrationId, setSraRegistrationId] = useState("");
  if (schools.length === 0) return <Alert tone="warning">No schools in {chapterShortName} have a registered Science Research Advisor yet. Ask a teacher at your school to <a className="font-medium underline" href={`/register/${chapterSlug}/sra`}>register as your SRA</a> first, then come back to register.{contactEmail && <> Questions? Email <a className="font-medium underline" href={`mailto:${contactEmail}`}>{contactEmail}</a>.</>}</Alert>;
  return <ActionForm action={registerStudentAction} className="space-y-8" scrollToError>
    <input type="hidden" name="chapter" value={chapterSlug} />
    <Alert tone="info">This first step only reserves your registration and records your project basics. After you register, your portal will guide you through the Statement of Outside Assistance (SOA) signatures, required research documents, and photo-release waiver. Google Slides are requested only if your project is selected for the fair.</Alert>
    <Section title="About you">
      <AccountFields user={user} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField name="grade" label="Grade" required><Select name="grade" required defaultValue=""><option value="">Select grade...</option>{GRADES.map((g) => <option key={g} value={g}>{g}th</option>)}</Select></FormField>
        <FormField name="shirtSize" label="Shirt size" required><Select name="shirtSize" required defaultValue=""><option value="">Select shirt size...</option>{SHIRT_SIZES.map((s) => <option key={s}>{s}</option>)}</Select></FormField>
      </div>
      <FormField name="schoolId" label="School" required hint="Only schools with a registered SRA are listed."><Select name="schoolId" required value={schoolId} onChange={(event) => { setSchoolId(event.target.value); setSraRegistrationId(""); }}><option value="">Select a school...</option>{schools.map((s) => <option key={s.id} value={s.id}>{s.name}{s.town ? ` (${s.town})` : ""}</option>)}</Select></FormField>
      <FormField name="sraRegistrationId" label="Science Research Advisor" required hint="Choose the SRA who should manage this project. Your registration does not require their approval."><Select name="sraRegistrationId" required value={sraRegistrationId} onChange={(event) => setSraRegistrationId(event.target.value)} disabled={!schoolId}><option value="">{schoolId ? "Choose an SRA..." : "Select a school first..."}</option>{schools.find((school) => school.id === schoolId)?.sras.map((sra) => <option key={sra.registration_id} value={sra.registration_id}>{sra.first_name} {sra.last_name}{sra.title ? ` · ${sra.title}` : ""}{sra.status === "pending" ? " · pending NJSRS approval" : ""}</option>)}</Select></FormField>
    </Section>
    <Section title="Team">
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="isTeam" checked={isTeam} onChange={(e) => setIsTeam(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand" />This is a team project (maximum 2 people)</label>
      {isTeam && <div className="space-y-5 border-l-4 border-brand-pale pl-4"><p className="text-sm font-light">Register once for the whole team. Your partner will receive an invitation to set up their own account.</p><div className="grid gap-5 sm:grid-cols-2"><FormField name="partnerFirstName" label="Partner first name" required><Input name="partnerFirstName" required maxLength={80} /></FormField><FormField name="partnerLastName" label="Partner last name" required><Input name="partnerLastName" required maxLength={80} /></FormField></div><FormField name="partnerEmail" label="Partner email" required><Input name="partnerEmail" type="email" required maxLength={254} /></FormField><div className="grid gap-5 sm:grid-cols-2"><FormField name="partnerGrade" label="Partner grade" required><Select name="partnerGrade" required defaultValue=""><option value="">Select grade...</option>{GRADES.map((g) => <option key={g} value={g}>{g}th</option>)}</Select></FormField><FormField name="partnerShirtSize" label="Partner shirt size" required><Select name="partnerShirtSize" required defaultValue=""><option value="">Select shirt size...</option>{SHIRT_SIZES.map((s) => <option key={s}>{s}</option>)}</Select></FormField></div></div>}
    </Section>
    <Section title="Project basics"><ProjectFields categories={categories} /></Section>
    <section className="border-2 border-brand bg-strip p-5" aria-labelledby="next-steps"><h2 id="next-steps" className="font-condensed text-xl uppercase tracking-tight text-brand">After registration</h2><ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2"><li>✓ Complete your electronic Statement of Outside Assistance (SOA) with student and parent/guardian signatures</li><li>✓ Invite your teacher and mentor to sign when applicable</li><li>✓ Upload your abstract, research paper, and conditional forms</li><li>✓ Ask your parent/guardian to opt out of photo use only if needed</li></ul><p className="mt-3 text-sm font-medium">Your dashboard will show every requirement and its deadline.</p></section>
    <div className="border-t-2 border-brand-pale pt-6"><p className="mb-5 text-sm font-light">Registration does not guarantee a place at the fair. Preliminary judging selects the projects displayed at NJSRS; complete the portal checklist by the published deadline to remain eligible.</p><SubmitButton pendingText="Registering...">Register as a student</SubmitButton></div>
  </ActionForm>;
}
