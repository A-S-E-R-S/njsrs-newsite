"use client";

import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Alert, Card, Input, Textarea } from "@/components/ui";
import { requestPhotoWaiverAction, saveSoaAction } from "@/app/actions/signatures";
import type { SignatureRequest } from "@/lib/signatures";
import { formatSignatureTimestamp } from "@/lib/signature-format";
import SignaturePadField from "@/components/signatures/SignaturePadField";

function status(requests: SignatureRequest[], role: SignatureRequest["signer_role"]) {
  const request = requests.filter((item) => item.signer_role === role).sort((a, b) => Date.parse(b.signed_at ?? b.expires_at) - Date.parse(a.signed_at ?? a.expires_at))[0];
  return request?.status === "signed" ? `Signed · ${formatSignatureTimestamp(request.signed_at)}` : request ? "Awaiting signature" : "Not requested";
}

export default function StudentCompliancePanel({ chapter, requests, artifacts, mentorInvolved, parentName, parentEmail }: { chapter: string; requests: SignatureRequest[]; artifacts: { purpose: "soa" | "photo_release"; signer_role: "student" | "parent" | "teacher" | "mentor"; signed_at: string }[]; mentorInvolved: boolean; parentName?: string | null; parentEmail?: string | null }) {
  const soa = requests.filter((request) => request.purpose === "soa");
  const photo = requests.filter((request) => request.purpose === "photo_release");
  const studentArtifact = artifacts.find((artifact) => artifact.purpose === "soa" && artifact.signer_role === "student");
  const photoArtifact = artifacts.find((artifact) => artifact.purpose === "photo_release");
  return <div className="space-y-6">
    <Card title="Electronic SOA signatures">
      <Alert tone="info">Complete the SOA here. Parent/guardian and teacher/SRA signatures are required. A separate mentor is optional; if you do not have one, your SRA certifies the mentor portion too.</Alert>
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4"><p><strong>Student:</strong> {studentArtifact ? `Signed · ${formatSignatureTimestamp(studentArtifact.signed_at)}` : "Not signed"}</p><p><strong>Parent:</strong> {status(soa, "parent")}</p><p><strong>Teacher/SRA:</strong> {status(soa, "teacher")}</p><p><strong>Mentor:</strong> {mentorInvolved ? status(soa, "mentor") : "Covered by SRA"}</p></div>
      <ActionForm action={saveSoaAction} className="mt-6 space-y-5" resetOnSuccess><input type="hidden" name="chapter" value={chapter} />
        <Textarea name="studentContribution" rows={3} required placeholder="What did you personally do on this project?" aria-label="Your contribution" />
        <Textarea name="outsideAssistance" rows={3} required placeholder="What outside assistance did you receive? Write N/A if none." aria-label="Outside assistance" />
        <Textarea name="aiDisclosure" rows={2} required placeholder="Describe AI or generative-tool use. Write N/A if none." aria-label="AI disclosure" />
        <div className="grid gap-4 sm:grid-cols-2"><Input name="parentName" defaultValue={parentName ?? ""} placeholder="Parent/guardian name" required /><Input name="parentEmail" defaultValue={parentEmail ?? ""} type="email" placeholder="Parent/guardian email" required /><Input name="teacherName" placeholder="Teacher or SRA name" required /><Input name="teacherEmail" type="email" placeholder="Teacher or SRA email" required /></div>
        <div><label className="flex items-start gap-3 text-sm"><input id="mentorInvolved" type="checkbox" name="mentorInvolved" className="peer mt-0.5 h-4 w-4 accent-brand" />A separate research mentor was involved</label><div className="mt-3 hidden border-l-4 border-brand-pale pl-4 peer-checked:block"><div className="grid gap-4 sm:grid-cols-2"><Input name="mentorName" placeholder="Mentor name" /><Input name="mentorEmail" type="email" placeholder="Mentor email" /></div></div><p className="mt-2 text-xs font-light text-ink-soft">No separate mentor? Leave this unchecked. Your SRA can certify both the SRA and mentor portions.</p></div>
        <div className="space-y-2"><p className="text-sm font-medium">Student signature</p><SignaturePadField /><Input name="studentSignature" placeholder="Type your full legal name as an identity record" required /><p className="text-xs font-light text-ink-soft">Your drawn signature and typed name are saved with the signing time and an integrity hash.</p></div>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="studentConsent" required className="mt-0.5 h-4 w-4 accent-brand" />I understand that my drawn signature and typed name form my electronic signature.</label>
        <SubmitButton pendingText="Sending signature requests...">Save SOA and send signature requests</SubmitButton>
      </ActionForm>
    </Card>
    <Card title="Photo release">
      <Alert tone="info">Photo release form waiver coming soon. If you want to opt out of having your photo taken, you and your parent/guardian must complete the electronic waiver below.</Alert>
      <p className="mt-4 text-sm font-light">Status: {photoArtifact ? `Parent/guardian signed · ${formatSignatureTimestamp(photoArtifact.signed_at)}` : photo.some((request) => request.status === "signed") ? `Parent/guardian signed · ${formatSignatureTimestamp(photo.find((request) => request.status === "signed")?.signed_at)}` : "Not signed"}</p>
      <ActionForm action={requestPhotoWaiverAction} className="mt-4 space-y-4" resetOnSuccess><input type="hidden" name="chapter" value={chapter} /><div className="grid gap-4 sm:grid-cols-2"><Input name="photoParentName" placeholder="Parent/guardian name" required /><Input name="photoParentEmail" type="email" placeholder="Parent/guardian email" required /></div><label className="flex items-start gap-3 text-sm"><input type="checkbox" name="photoConsent" required className="mt-0.5 h-4 w-4 accent-brand" />I am requesting to opt out of photo and video use and want my parent/guardian to sign the waiver.</label><SubmitButton className="px-4 py-2" pendingText="Sending...">Send photo waiver to parent</SubmitButton></ActionForm>
    </Card>
  </div>;
}
