"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Alert, Card, Field, Input, Textarea, buttonClass } from "@/components/ui";
import { requestPhotoWaiverAction, saveSoaAction } from "@/app/actions/signatures";
import type { SignatureRequest } from "@/lib/signatures";
import { formatSignatureTimestamp } from "@/lib/signature-format";
import SignaturePadField from "@/components/signatures/SignaturePadField";
import { PHOTO_RELEASE_NOTE, PHOTO_RELEASE_TEXT } from "@/lib/photo-release";

function status(requests: SignatureRequest[], role: SignatureRequest["signer_role"]) {
  const request = requests.filter((item) => item.signer_role === role).sort((a, b) => Date.parse(b.signed_at ?? b.expires_at) - Date.parse(a.signed_at ?? a.expires_at))[0];
  return request?.status === "signed" ? `Signed · ${formatSignatureTimestamp(request.signed_at)}` : request ? "Awaiting signature" : "Not requested";
}

export default function StudentCompliancePanel({ chapter, requests, artifacts, mentorInvolved, photoOptOutRequested, photoOptOut, soaReviewStatus, soaReviewNotes, parentName, parentEmail, soaEditUnlocked = false, soaDeadlinePassed = false }: { chapter: string; requests: SignatureRequest[]; artifacts: { purpose: "soa" | "photo_release"; signer_role: "student" | "parent" | "teacher" | "mentor"; signed_at: string }[]; mentorInvolved: boolean; photoOptOutRequested?: number | null; photoOptOut?: number | null; soaReviewStatus?: string | null; soaReviewNotes?: string | null; parentName?: string | null; parentEmail?: string | null; soaEditUnlocked?: boolean; soaDeadlinePassed?: boolean }) {
  const [hasMentor, setHasMentor] = useState(mentorInvolved);
  const soa = requests.filter((request) => request.purpose === "soa");
  const studentArtifact = artifacts.find((artifact) => artifact.purpose === "soa" && artifact.signer_role === "student");
  return <div className="space-y-6">
    <Card title="Electronic SOA signatures">
      {soaReviewStatus === "needs_revision" && <Alert tone="warning">An administrator returned this SOA for changes.{soaReviewNotes ? ` Feedback: ${soaReviewNotes}` : " Review the feedback and resubmit the SOA below."}</Alert>}
      <Alert tone="info">Complete the SOA here. Parent/guardian and teacher/SRA signatures are required. A separate mentor is optional; if you do not have one, your SRA certifies the mentor portion too.</Alert>
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4"><p><strong>Student:</strong> {studentArtifact ? `Signed · ${formatSignatureTimestamp(studentArtifact.signed_at)}` : "Not signed"}</p><p><strong>Parent:</strong> {status(soa, "parent")}</p><p><strong>Teacher/SRA:</strong> {status(soa, "teacher")}</p><p><strong>Mentor:</strong> {mentorInvolved ? status(soa, "mentor") : "Covered by SRA"}</p></div>
      {soaDeadlinePassed && !soaEditUnlocked ? <p className="mt-5 text-sm font-medium text-ink-soft">SOA editing is closed after the deadline. An administrator must unlock the SOA before it can be changed.</p> : <ActionForm action={saveSoaAction} className="mt-6 space-y-5" resetOnSuccess><input type="hidden" name="chapter" value={chapter} />
        <Field label="Your contribution" required hint="Describe what you personally did on this project."><Textarea name="studentContribution" rows={3} required aria-label="Your contribution" /></Field>
        <Field label="Outside assistance" required hint="Describe assistance you received. Write N/A if none."><Textarea name="outsideAssistance" rows={3} required aria-label="Outside assistance" /></Field>
        <Field label="AI or generative-tool use" required hint="Describe any use. Write N/A if none."><Textarea name="aiDisclosure" rows={2} required aria-label="AI disclosure" /></Field>
        <Field label="Safety and ethical requirements" required hint="Explain how safety and ethical requirements were handled. Mention IRB, IACUC, biosafety, or other approvals when applicable; write N/A if none were required."><Textarea name="safetyEthics" rows={3} required aria-label="Safety and ethical requirements" /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Parent/guardian name" required><Input name="parentName" defaultValue={parentName ?? ""} required /></Field><Field label="Parent/guardian email" required><Input name="parentEmail" defaultValue={parentEmail ?? ""} type="email" required /></Field><Field label="Teacher or SRA name" required><Input name="teacherName" required /></Field><Field label="Teacher or SRA email" required><Input name="teacherEmail" type="email" required /></Field></div>
        <div><label className="flex items-start gap-3 text-sm font-medium"><input id="mentorInvolved" type="checkbox" name="mentorInvolved" checked={hasMentor} onChange={(event) => setHasMentor(event.target.checked)} className="mt-0.5 h-4 w-4 accent-brand" />A separate research mentor was involved</label>{hasMentor && <div className="mt-3 border-l-4 border-brand-pale pl-4"><div className="grid gap-4 sm:grid-cols-2"><Field label="Mentor name" required><Input name="mentorName" required /></Field><Field label="Mentor email" required><Input name="mentorEmail" type="email" required /></Field></div><Field label="Mentor&apos;s contribution" required hint="Describe what the mentor contributed technically or scientifically. Write N/A if none."><Textarea name="mentorContribution" rows={3} required /></Field></div>}<p className="mt-2 text-xs font-light text-ink-soft">No separate mentor? Leave this unchecked. Your SRA can certify both the SRA and mentor portions.</p></div>
        <div className="space-y-2"><p id="signature-pad-label" className="text-sm font-medium">Student signature <span className="text-red-700">*</span></p><SignaturePadField /><Field label="Typed full legal name" required hint="This identifies the signer alongside the drawn signature."><Input name="studentSignature" required /></Field><p className="text-xs font-light text-ink-soft">Your drawn signature and typed name are saved with the signing time and an integrity hash.</p></div>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="studentConsent" required className="mt-0.5 h-4 w-4 accent-brand" />I understand that my drawn signature and typed name form my electronic signature.</label>
        <SubmitButton pendingText="Sending signature requests...">Save SOA and send signature requests</SubmitButton>
      </ActionForm>}
    </Card>
  </div>;
}

export function PhotoReleasePanel({ chapter, requests, artifacts, photoOptOut }: { chapter: string; requests: SignatureRequest[]; artifacts: { purpose: "soa" | "photo_release"; signer_role: "student" | "parent" | "teacher" | "mentor"; signed_at: string }[]; photoOptOut?: number | null }) {
  const [changeRequest, setChangeRequest] = useState(false);
  const photo = requests.filter((request) => request.purpose === "photo_release");
  const photoArtifact = artifacts.find((artifact) => artifact.purpose === "photo_release");
  const pending = photo.some((request) => request.status === "pending");
  return <Card title="Photo release waiver (opt-out)">
    <div className="space-y-3 border-2 border-brand-pale bg-strip p-4 text-sm"><p className="font-light">The standard release grants permission for NJSRS to use event photos, recordings, and project materials. Use the opt-out checkbox below if you do not grant that permission.</p><p className="font-light">{PHOTO_RELEASE_TEXT}</p><p className="text-xs font-light text-ink-soft">{PHOTO_RELEASE_NOTE}</p></div>
    <p className="mt-4 text-sm font-light">Status: {photoArtifact ? `${photoOptOut ? "Parent/guardian signed opt-out" : "Parent/guardian granted permission"} · ${formatSignatureTimestamp(photoArtifact.signed_at)}` : pending ? "Awaiting parent/guardian signature" : photo.some((request) => request.status === "signed") ? `Parent/guardian signed · ${formatSignatureTimestamp(photo.find((request) => request.status === "signed")?.signed_at)}` : "Not sent"}</p>
    {pending && !changeRequest ? <div className="mt-4 flex flex-wrap items-center gap-3 border-2 border-brand-pale bg-strip p-4"><p className="text-sm font-light">A request is already with your parent/guardian. We will not send duplicate requests.</p><button type="button" onClick={() => setChangeRequest(true)} className="border-2 border-brand px-3 py-2 text-sm font-medium text-brand hover:bg-brand hover:text-white">Change choice or resend request</button></div> : <ActionForm action={requestPhotoWaiverAction} className="mt-4 space-y-4" resetOnSuccess><input type="hidden" name="chapter" value={chapter} />{changeRequest && <input type="hidden" name="changePhotoChoice" value="1" />}<div className="grid gap-4 sm:grid-cols-2"><Field label="Parent/guardian name" required><Input name="photoParentName" required /></Field><Field label="Parent/guardian email" required><Input name="photoParentEmail" type="email" required /></Field></div><label className="flex items-start gap-3 text-sm"><input type="checkbox" name="photoConsent" required className="mt-0.5 h-4 w-4 accent-brand" />I am asking my parent/guardian to review and sign this waiver.</label><label className="flex items-start gap-3 text-sm"><input type="checkbox" name="photoOptOut" className="mt-0.5 h-4 w-4 accent-brand" />I do not grant permission for my photo or recording to be used and want my parent/guardian to sign the opt-out waiver.</label><SubmitButton className={`${buttonClass} px-4 py-2`} pendingText="Sending...">{changeRequest ? "Confirm choice and resend waiver" : "Email photo release waiver to parent/guardian"}</SubmitButton></ActionForm>}
  </Card>;
}
