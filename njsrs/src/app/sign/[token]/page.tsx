import type { Metadata } from "next";
import { getSignatureRequestByToken } from "@/lib/signatures";
import { signSignatureRequestAction } from "@/app/actions/signatures";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { Alert, Field, Input, PageShell } from "@/components/ui";
import SignaturePadField from "@/components/signatures/SignaturePadField";
import { TECHNICAL_ASSURANCE_TEXT } from "@/lib/signatures";
import { PHOTO_RELEASE_NOTE, PHOTO_RELEASE_TEXT } from "@/lib/photo-release";

export const metadata: Metadata = { title: "Electronic signature", robots: { index: false } };

export default async function SignaturePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ complete?: string }> }) {
  const { token } = await params;
  const request = await getSignatureRequestByToken(token);
  const complete = (await searchParams).complete === "1";
  if (!request) return <PageShell eyebrow="NJSRS electronic signature" title="Signature link unavailable"><Alert tone="error">This link is invalid. Ask the student to send a new signature request.</Alert></PageShell>;
  if (complete || request.status === "signed") return <PageShell eyebrow="NJSRS electronic signature" title="Signature recorded"><Alert tone="success">Your electronic signature was recorded securely. You can close this page.</Alert></PageShell>;
  if (request.status !== "pending" || Date.parse(request.expires_at) < Date.now()) return <PageShell eyebrow="NJSRS electronic signature" title="Signature link expired"><Alert tone="error">This signature link is no longer active. Ask the student to send a new request from their portal.</Alert></PageShell>;
  const title = request.purpose === "photo_release" ? "Photo release waiver (opt-out)" : "Statement of Outside Assistance";
  return <PageShell eyebrow="NJSRS electronic signature" title={title} intro={`You were invited to sign as the ${request.signer_role}. Review the request with the student before signing.`} width="max-w-xl">
    <Alert tone="info">This signature is recorded with your name, the time it was signed, and a secure audit record. The link expires after seven days.</Alert>
    {request.purpose === "photo_release" && <div className="mt-5 space-y-3 border-2 border-brand-pale bg-strip p-4 text-sm"><p className="font-medium">Photo release waiver (opt-out)</p><p className="font-light">{PHOTO_RELEASE_TEXT}</p><p className="font-medium">Choice for this request: {request.photo_opt_out ? "The participant is requesting to opt out of photography and recording." : "The participant is granting permission for photography and recording."}</p><p className="text-xs font-light text-ink-soft">{PHOTO_RELEASE_NOTE}</p></div>}
    <ActionForm action={signSignatureRequestAction} className="mt-6 space-y-5"><input type="hidden" name="token" value={token} /><div><p id="signature-pad-label" className="text-sm font-medium">Draw your signature <span className="text-red-700">*</span></p><SignaturePadField /></div><Field label="Type your full legal name (identity record)" required><Input name="signature" defaultValue={request.signer_name} autoComplete="name" required maxLength={160} /></Field>{(request.signer_role === "teacher" || request.signer_role === "mentor") && <div className="border-l-4 border-brand-pale bg-strip px-4 py-3 text-sm"><p className="font-medium">Technical assurance</p><p className="mt-1 font-light">{TECHNICAL_ASSURANCE_TEXT}</p><label className="mt-3 flex items-start gap-3"><input type="checkbox" name="assurance" required className="mt-0.5 h-4 w-4 accent-brand" />I confirm this assurance.</label></div>}{request.purpose === "soa" && request.signer_role === "parent" && <div className="border-l-4 border-brand-pale bg-strip px-4 py-3 text-sm"><p className="font-medium">Photo and media permission</p><p className="mt-1 font-light">The standard permission allows NJSRS to use event photos, recordings, and project materials for educational, promotional, and archival purposes.</p><label className="mt-3 flex items-start gap-3"><input type="checkbox" name="photoReleaseAcknowledged" required className="mt-0.5 h-4 w-4 accent-brand" />I understand and approve the standard photo and media permission.</label><label className="mt-3 flex items-start gap-3"><input type="checkbox" name="photoOptOut" className="mt-0.5 h-4 w-4 accent-brand" />I do not grant permission and want to opt out.</label></div>}<label className="flex items-start gap-3 text-sm"><input type="checkbox" name="consent" required className="mt-0.5 h-4 w-4 accent-brand" />I agree that my drawn signature and typed name are my electronic signature for this NJSRS form.</label><SubmitButton pendingText="Recording signature...">Sign electronically</SubmitButton></ActionForm>
  </PageShell>;
}
