"use client";

import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Alert, Card, Input, Textarea } from "@/components/ui";
import { requestPhotoWaiverAction, saveSoaAction } from "@/app/actions/signatures";
import type { SignatureRequest } from "@/lib/signatures";

function status(requests: SignatureRequest[], role: SignatureRequest["signer_role"]) {
  const request = requests.find((item) => item.signer_role === role);
  return request?.status === "signed" ? "Signed" : request ? "Awaiting signature" : "Not requested";
}

export default function StudentCompliancePanel({ chapter, requests, parentName, parentEmail }: { chapter: string; requests: SignatureRequest[]; parentName?: string | null; parentEmail?: string | null }) {
  const soa = requests.filter((request) => request.purpose === "soa");
  const photo = requests.filter((request) => request.purpose === "photo_release");
  return <div className="space-y-6">
    <Card title="Electronic SOA signatures">
      <Alert tone="info">Complete the SOA here. NJSRS sends secure signing links to the parent/guardian, teacher, and mentor when applicable. You do not need to upload a paper signature.</Alert>
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-3"><p><strong>Parent:</strong> {status(soa, "parent")}</p><p><strong>Teacher:</strong> {status(soa, "teacher")}</p><p><strong>Mentor:</strong> {status(soa, "mentor")}</p></div>
      <ActionForm action={saveSoaAction} className="mt-6 space-y-5" resetOnSuccess><input type="hidden" name="chapter" value={chapter} />
        <Textarea name="studentContribution" rows={3} required placeholder="What did you personally do on this project?" aria-label="Your contribution" />
        <Textarea name="outsideAssistance" rows={3} required placeholder="What outside assistance did you receive? Write N/A if none." aria-label="Outside assistance" />
        <Textarea name="aiDisclosure" rows={2} required placeholder="Describe AI or generative-tool use. Write N/A if none." aria-label="AI disclosure" />
        <div className="grid gap-4 sm:grid-cols-2"><Input name="parentName" defaultValue={parentName ?? ""} placeholder="Parent/guardian name" required /><Input name="parentEmail" defaultValue={parentEmail ?? ""} type="email" placeholder="Parent/guardian email" required /><Input name="teacherName" placeholder="Teacher name" required /><Input name="teacherEmail" type="email" placeholder="Teacher email" required /></div>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="mentorInvolved" className="mt-0.5 h-4 w-4 accent-brand" />A supervising research mentor was involved</label>
        <div className="grid gap-4 sm:grid-cols-2"><Input name="mentorName" placeholder="Mentor name, if applicable" /><Input name="mentorEmail" type="email" placeholder="Mentor email, if applicable" /></div>
        <Input name="studentSignature" placeholder="Your full legal name — student electronic signature" required />
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="studentConsent" required className="mt-0.5 h-4 w-4 accent-brand" />I understand that typing my name is my electronic signature.</label>
        <SubmitButton pendingText="Sending signature requests...">Save SOA and send signature requests</SubmitButton>
      </ActionForm>
    </Card>
    <Card title="Photo release">
      <Alert tone="info">Photo release form waiver coming soon. If you want to opt out of having your photo taken, you and your parent/guardian must complete the electronic waiver below.</Alert>
      <p className="mt-4 text-sm font-light">Status: {photo.some((request) => request.status === "signed") ? "Parent/guardian signed" : "Not signed"}</p>
      <ActionForm action={requestPhotoWaiverAction} className="mt-4 space-y-4" resetOnSuccess><input type="hidden" name="chapter" value={chapter} /><div className="grid gap-4 sm:grid-cols-2"><Input name="photoParentName" placeholder="Parent/guardian name" required /><Input name="photoParentEmail" type="email" placeholder="Parent/guardian email" required /></div><label className="flex items-start gap-3 text-sm"><input type="checkbox" name="photoConsent" required className="mt-0.5 h-4 w-4 accent-brand" />I am requesting to opt out of photo and video use and want my parent/guardian to sign the waiver.</label><SubmitButton className="px-4 py-2" pendingText="Sending...">Send photo waiver to parent</SubmitButton></ActionForm>
    </Card>
  </div>;
}
