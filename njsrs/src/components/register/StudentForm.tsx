"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import FormField from "@/components/FormField";
import SubmitButton from "@/components/SubmitButton";
import AccountFields, { type AccountUser } from "@/components/register/AccountFields";
import ProjectFields from "@/components/register/ProjectFields";
import { Alert, Input, Select, Textarea } from "@/components/ui";
import { registerStudentAction } from "@/app/actions/register";
import { documentConditionApplies, GRADES, SHIRT_SIZES } from "@/lib/options";
import type { DocumentRequirement } from "@/lib/documents";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-5 border-t-2 border-brand-pale pt-6">
      <h2 className="font-condensed text-xl uppercase tracking-tight text-brand">{title}</h2>
      {children}
    </section>
  );
}

export default function StudentForm({
  chapterSlug,
  chapterShortName,
  contactEmail,
  user,
  schools,
  categories,
  documentRequirements,
}: {
  chapterSlug: string;
  chapterShortName: string;
  contactEmail: string | null;
  user: AccountUser;
  schools: { id: string; name: string; town: string }[];
  categories: string[];
  documentRequirements: DocumentRequirement[];
}) {
  const [isTeam, setIsTeam] = useState(false);
  const [mentorInvolved, setMentorInvolved] = useState(false);
  const [methods, setMethods] = useState<string[]>([]);

  if (schools.length === 0) {
    return (
      <Alert tone="warning">
        No schools in {chapterShortName} have a registered Science Research Advisor yet. Ask a teacher at your
        school to <a className="font-medium underline" href={`/register/${chapterSlug}/sra`}>register as your SRA</a>{" "}
        first, then come back to register.
        {contactEmail && (
          <>
            {" "}
            Questions? Email <a className="font-medium underline" href={`mailto:${contactEmail}`}>{contactEmail}</a>.
          </>
        )}
      </Alert>
    );
  }

  return (
    <ActionForm action={registerStudentAction} className="space-y-8" scrollToError>
      <input type="hidden" name="chapter" value={chapterSlug} />

      <Alert tone="warning">
        By the registration deadline, submit your project information, electronic SOA, 5–20 page research report, abstract, and any applicable approval forms. Google Slides links are requested only after fair participants are announced.
      </Alert>

      <Section title="About you">
        <AccountFields user={user} />
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField name="grade" label="Grade" required>
            <Select name="grade" required defaultValue="">
              <option value="">Select grade...</option>
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}th
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="shirtSize" label="Shirt size" required>
            <Select name="shirtSize" required defaultValue="">
              <option value="">Select shirt size...</option>
              {SHIRT_SIZES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </FormField>
        </div>
        <FormField
          name="schoolId"
          label="School"
          required
          hint="Only schools with a registered Science Research Advisor are listed. Don't see yours? Your advisor needs to register first."
        >
          <Select name="schoolId" required defaultValue="">
            <option value="">Select a school...</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.town ? ` (${s.town})` : ""}
              </option>
            ))}
          </Select>
        </FormField>
      </Section>

      <Section title="Team">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="isTeam"
            checked={isTeam}
            onChange={(e) => setIsTeam(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-brand"
          />
          This is a team project (maximum 2 people)
        </label>
        {isTeam && (
          <div className="space-y-5 border-l-4 border-brand-pale pl-4">
            <p className="text-sm font-light">
              Register once for the whole team. We&apos;ll email your partner a link to set their own password and
              view the shared project. Your partner must attend the same school.
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField name="partnerFirstName" label="Partner first name" required>
                <Input name="partnerFirstName" required maxLength={80} />
              </FormField>
              <FormField name="partnerLastName" label="Partner last name" required>
                <Input name="partnerLastName" required maxLength={80} />
              </FormField>
            </div>
            <FormField name="partnerEmail" label="Partner email" required>
              <Input name="partnerEmail" type="email" required maxLength={254} />
            </FormField>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField name="partnerGrade" label="Partner grade" required>
                <Select name="partnerGrade" required defaultValue="">
                  <option value="">Select grade...</option>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}th
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField name="partnerShirtSize" label="Partner shirt size" required>
                <Select name="partnerShirtSize" required defaultValue="">
                  <option value="">Select shirt size...</option>
                  {SHIRT_SIZES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              </FormField>
            </div>
          </div>
        )}
      </Section>

      <Section title="Project">
        <ProjectFields categories={categories} onMethodsChange={setMethods} />
      </Section>

      <Section title="Statement of Outside Assistance">
        <Alert tone="info">
          Complete this electronic SOA before submitting. Each student must have their own student, parent/guardian,
          and teacher signatures. A supervising mentor signs only when one was involved. Typing a full name is an
          electronic signature and records the submission time. The attached paper form is being replaced by this
          online form.
        </Alert>
        <FormField name="soaStudentContribution" label="What did you personally do on this project?" required>
          <Textarea name="soaStudentContribution" rows={4} required maxLength={5000} />
        </FormField>
        <FormField name="soaOutsideAssistance" label="What outside assistance did you receive?" required hint="Write N/A if none.">
          <Textarea name="soaOutsideAssistance" rows={3} required maxLength={5000} />
        </FormField>
        <FormField name="soaAiDisclosure" label="AI or generative-tool disclosure" required hint="Describe any use, or write N/A.">
          <Textarea name="soaAiDisclosure" rows={3} required maxLength={3000} />
        </FormField>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField name="soaTeacherName" label="Teacher name" required>
            <Input name="soaTeacherName" required maxLength={160} />
          </FormField>
          <FormField name="soaTeacherSignature" label="Teacher electronic signature" required>
            <Input name="soaTeacherSignature" required maxLength={160} placeholder="Type full name" />
          </FormField>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="mentorInvolved" checked={mentorInvolved} onChange={(e) => setMentorInvolved(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand" />
          A supervising research mentor was involved
        </label>
        {mentorInvolved && (
          <div className="grid gap-5 border-l-4 border-brand-pale pl-4 sm:grid-cols-2">
            <FormField name="soaMentorName" label="Mentor name" required>
              <Input name="soaMentorName" required={mentorInvolved} maxLength={160} />
            </FormField>
            <FormField name="soaMentorSignature" label="Mentor electronic signature" required>
              <Input name="soaMentorSignature" required={mentorInvolved} maxLength={160} placeholder="Type full name" />
            </FormField>
          </div>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField name="soaParentName" label="Parent/guardian name" required>
            <Input name="soaParentName" required maxLength={160} />
          </FormField>
          <FormField name="soaParentSignature" label="Parent/guardian electronic signature" required>
            <Input name="soaParentSignature" required maxLength={160} placeholder="Type full name" />
          </FormField>
        </div>
        <FormField name="soaStudentSignature" label="Student electronic signature" required hint="Type your full name to sign.">
          <Input name="soaStudentSignature" required maxLength={160} />
        </FormField>
      </Section>

      <Section title="Photo release">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="photoReleaseOptOut" required className="mt-0.5 h-4 w-4 accent-brand" />
          I do not want NJSRS to use photos or video of me. <span className="text-ink-soft">Photo release coming soon.</span>
        </label>
      </Section>

      {documentRequirements.filter((requirement) => documentConditionApplies(requirement.condition_key, methods)).length > 0 && (
        <Section title="Required files">
          <Alert tone="info">
            This checklist updates as you describe your project. You will only see files relevant to the research conditions you selected. You can change those selections before submitting.
          </Alert>
          <div className="space-y-5">
            {documentRequirements.filter((requirement) => documentConditionApplies(requirement.condition_key, methods)).map((requirement) => (
              <FormField
                key={requirement.id}
                name={`document_${requirement.id}`}
                label={requirement.name}
                required={!!requirement.required}
                hint={`${requirement.description} Accepted: ${requirement.allowed_extensions.toUpperCase()} · limit ${Math.round(requirement.max_bytes / (1024 * 1024))} MB${requirement.deadline ? ` · due ${requirement.deadline}` : ""}`}
              >
                <Input name={`document_${requirement.id}`} type="file" multiple={requirement.max_files > 1} accept={requirement.allowed_extensions.split(",").map((ext) => `.${ext.trim()}`).join(",")} required={!!requirement.required} />
              </FormField>
            ))}
          </div>
        </Section>
      )}

      <section className="border-2 border-brand bg-strip p-5" aria-labelledby="registration-preflight">
        <h2 id="registration-preflight" className="font-condensed text-xl uppercase tracking-tight text-brand">Before you submit</h2>
        <p className="mt-2 text-sm font-light">The form will also highlight anything missing. Confirm these items now:</p>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <li>✓ School with a registered SRA</li>
          <li>✓ Project title, description, domain, and method</li>
          <li>✓ Student, parent/guardian, and teacher signatures</li>
          <li>✓ Mentor signature if a mentor was involved</li>
          <li>✓ 5–20 page research report and abstract</li>
          <li>✓ Conditional research documents, if shown above</li>
        </ul>
        <p className="mt-3 text-sm font-medium">Everything is due by the registration deadline shown above. No exceptions.</p>
      </section>

      <div className="border-t-2 border-brand-pale pt-6">
        <p className="mb-5 text-sm font-light">
          Your registration is submitted immediately after your SRA registers your school; SRA approval is not required
          for student registration. Registration does not guarantee a place at the fair: preliminary judging selects the
          projects displayed at the event. Complete payment in advance and keep your SOA signatures current.
        </p>
        <SubmitButton pendingText="Registering...">Register as a student</SubmitButton>
      </div>
    </ActionForm>
  );
}
