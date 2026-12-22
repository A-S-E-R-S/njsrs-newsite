"use server";

import { redirect } from "next/navigation";
import { audit, first, newId, run } from "@/lib/db";
import { appUrl, sendEmail, signatureRequestEmail, soaProgressEmail } from "@/lib/email";
import { getCurrentUser } from "@/lib/auth";
import { getChapter, isDatePastInEastern } from "@/lib/chapters";
import { getUserRegistrationInChapter } from "@/lib/registrations";
import { PHOTO_RELEASE_NOTE, PHOTO_RELEASE_TEXT } from "@/lib/photo-release";
import { type ActionState, bool, isEmail, str, text } from "@/lib/form";
import { getSignatureRequestByToken, hashSignatureToken, newSignatureToken, saveSignatureArtifact, TECHNICAL_ASSURANCE_TEXT } from "@/lib/signatures";

const EXPIRY_DAYS = 7;

async function ownStudent(chapter: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  const registration = await getUserRegistrationInChapter(user.id, chapter);
  if (!registration || registration.role !== "student" || registration.status === "withdrawn" || registration.status === "rejected") return null;
  return { user, registration };
}

async function createRequest(registrationId: string, chapter: string, purpose: "soa" | "photo_release", role: "parent" | "teacher" | "mentor", name: string, email: string) {
  const token = newSignatureToken();
  const expires = new Date(Date.now() + EXPIRY_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const id = newId();
  await run("DELETE FROM signature_requests WHERE registration_id = ? AND purpose = ? AND signer_role = ? AND status = 'pending'", registrationId, purpose, role);
  await run(
    `INSERT INTO signature_requests (id, registration_id, chapter_slug, purpose, signer_role, signer_name, signer_email, token_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, registrationId, chapter, purpose, role, name, email, await hashSignatureToken(token), expires
  );
  return { id, token };
}

async function recordInviteDelivery(requestId: string, message: Parameters<typeof sendEmail>[0]): Promise<boolean> {
  const sent = await sendEmail(message);
  await run("UPDATE signature_requests SET email_sent_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE email_sent_at END, email_error = CASE WHEN ? = 1 THEN NULL ELSE 'Cloudflare Email Sending did not accept this message.' END, updated_at = CURRENT_TIMESTAMP WHERE id = ?", sent ? 1 : 0, sent ? 1 : 0, requestId);
  return sent;
}

export async function saveSoaAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapterSlug = str(fd, "chapter");
  const loaded = await ownStudent(chapterSlug);
  if (!loaded) return { error: "Only an active student can save this SOA." };
  const { user, registration } = loaded;
  const chapter = await getChapter(chapterSlug);
  if (!chapter) return { error: "Event not found." };
  if (isDatePastInEastern(chapter.registrationDeadline) && !registration.soa_edit_unlocked) return { error: "The SOA deadline has passed. Ask an administrator to unlock the SOA before changing it." };
  const studentSignature = str(fd, "studentSignature", 160);
  const studentSignatureSvg = str(fd, "signatureSvg", 500_000);
  const parentName = str(fd, "parentName", 160);
  const parentEmail = str(fd, "parentEmail", 254).toLowerCase();
  const teacherName = str(fd, "teacherName", 160);
  const teacherEmail = str(fd, "teacherEmail", 254).toLowerCase();
  const mentorInvolved = bool(fd, "mentorInvolved");
  const mentorName = str(fd, "mentorName", 160);
  const mentorEmail = str(fd, "mentorEmail", 254).toLowerCase();
  const mentorContribution = text(fd, "mentorContribution", 5000);
  const safetyEthics = text(fd, "safetyEthics", 5000);
  const errors: Record<string, string> = {};
  if (!studentSignature) errors.studentSignature = "Type your full legal name to sign.";
  if (!studentSignatureSvg.startsWith("<svg")) errors.signatureSvg = "Draw your signature in the signature box.";
  if (!bool(fd, "studentConsent")) errors.studentConsent = "Confirm that you understand this is an electronic signature.";
  if (!parentName) errors.parentName = "Parent/guardian name is required.";
  if (!isEmail(parentEmail)) errors.parentEmail = "Enter a valid parent/guardian email.";
  if (!teacherName) errors.teacherName = "Teacher name is required.";
  if (!isEmail(teacherEmail)) errors.teacherEmail = "Enter a valid teacher email.";
  if (mentorInvolved && (!mentorName || !isEmail(mentorEmail))) errors.mentorEmail = "Enter the mentor's name and valid email when a mentor was involved.";
  if (mentorInvolved && !mentorContribution) errors.mentorContribution = "Describe the mentor's contribution, or write N/A if none.";
  if (!safetyEthics) errors.safetyEthics = "Describe how safety and ethical requirements were handled, or write N/A if none were required.";
  if (!text(fd, "studentContribution", 5000)) errors.studentContribution = "Describe your contribution.";
  if (!text(fd, "outsideAssistance", 5000)) errors.outsideAssistance = "Describe assistance, or write N/A.";
  if (!text(fd, "aiDisclosure", 3000)) errors.aiDisclosure = "Describe AI or generative-tool use, or write N/A.";
  if (Object.keys(errors).length) return { error: "Please complete the SOA fields before sending signature requests.", fieldErrors: errors };
  if (!mentorInvolved) {
    // A separate mentor is optional. Remove any stale mentor invitation if a
    // student previously selected the checkbox and later changed their answer.
    await run("DELETE FROM signature_requests WHERE registration_id = ? AND purpose = 'soa' AND signer_role = 'mentor'", registration.id);
  }
  await run(`UPDATE registrations SET soa_student_signature = ?, soa_student_contribution = ?, soa_outside_assistance = ?, soa_ai_disclosure = ?, soa_parent_name = ?, soa_parent_email = ?, soa_teacher_name = ?, soa_teacher_email = ?, soa_mentor_involved = ?, soa_mentor_name = ?, soa_mentor_email = ?, soa_mentor_contribution = ?, soa_safety_ethics = ?, soa_completed_at = NULL, soa_review_status = 'pending', soa_review_notes = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, studentSignature, text(fd, "studentContribution", 5000), text(fd, "outsideAssistance", 5000), text(fd, "aiDisclosure", 3000), parentName, parentEmail, teacherName, teacherEmail, mentorInvolved ? 1 : 0, mentorInvolved ? mentorName : null, mentorInvolved ? mentorEmail : null, mentorInvolved ? mentorContribution : null, safetyEthics, registration.id);
  try {
    await saveSignatureArtifact({ registrationId: registration.id, chapterSlug, purpose: "soa", signerRole: "student", signatureText: studentSignature, svg: studentSignatureSvg });
  } catch {
    return { error: "The signature could not be securely stored. Please draw it again and retry." };
  }
  const studentName = `${user.firstName} ${user.lastName}`;
  const base = await appUrl();
  const requests = [
    { role: "parent" as const, name: parentName, email: parentEmail },
    { role: "teacher" as const, name: teacherName, email: teacherEmail },
    ...(mentorInvolved ? [{ role: "mentor" as const, name: mentorName, email: mentorEmail }] : []),
  ];
  const failedInvites: string[] = [];
  for (const request of requests) {
    const created = await createRequest(registration.id, chapterSlug, "soa", request.role, request.name, request.email);
    const sent = await recordInviteDelivery(created.id, signatureRequestEmail(request.email, request.name, studentName, chapter.shortName, "soa", `${base}/sign/${created.token}`, chapter.email ?? undefined));
    if (!sent) failedInvites.push(request.role);
  }
  await audit(user.id, chapterSlug, "soa.signature_requests.sent", registration.id, requests.map((r) => r.role).join(","));
  if (registration.soa_edit_unlocked) await run("UPDATE registrations SET soa_edit_unlocked = 0, soa_edit_unlocked_by = NULL, soa_edit_unlocked_at = NULL WHERE id = ?", registration.id);
  return { message: failedInvites.length ? `Statement of Outside Assistance saved, but email delivery failed for: ${failedInvites.join(", ")}. Check the addresses or resend.` : mentorInvolved ? "Statement of Outside Assistance saved. Signature links were sent to the parent/guardian, teacher, and mentor." : "Statement of Outside Assistance saved. Signature links were sent to the parent/guardian and teacher/SRA.", ok: Date.now() };
}

export async function requestPhotoWaiverAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapterSlug = str(fd, "chapter");
  const loaded = await ownStudent(chapterSlug);
  if (!loaded) return { error: "Only an active student can request this waiver." };
  const parentName = str(fd, "photoParentName", 160);
  const parentEmail = str(fd, "photoParentEmail", 254).toLowerCase();
  if (!parentName || !isEmail(parentEmail) || !bool(fd, "photoConsent")) return { error: "Enter a parent/guardian name and email, then confirm that you want to opt out of photo use." };
  const chapter = await getChapter(chapterSlug);
  if (!chapter) return { error: "Event not found." };
  const photoOptOut = bool(fd, "photoOptOut");
  const pendingRequest = await first<{ id: string }>("SELECT id FROM signature_requests WHERE registration_id = ? AND purpose = 'photo_release' AND signer_role = 'parent' AND status = 'pending'", loaded.registration.id);
  if (pendingRequest && !bool(fd, "changePhotoChoice")) return { error: "A parent/guardian signature request is already pending. Choose ‘Change choice or resend request’ before sending another one." };
  await run("UPDATE registrations SET photo_release_parent_name = ?, photo_release_parent_email = ?, photo_release_opt_out_requested = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", parentName, parentEmail, photoOptOut ? 1 : 0, loaded.registration.id);
  const created = await createRequest(loaded.registration.id, chapterSlug, "photo_release", "parent", parentName, parentEmail);
  await run("UPDATE signature_requests SET photo_opt_out = ? WHERE id = ?", photoOptOut ? 1 : 0, created.id);
  const sent = await recordInviteDelivery(created.id, signatureRequestEmail(parentEmail, parentName, `${loaded.user.firstName} ${loaded.user.lastName}`, chapter.shortName, "photo_release", `${await appUrl()}/sign/${created.token}`, chapter.email ?? undefined, photoOptOut));
  await audit(loaded.user.id, chapterSlug, "photo_release.signature_request.sent", loaded.registration.id);
  return { message: sent ? (photoOptOut ? "The photo release waiver (opt-out) was sent to your parent/guardian for electronic signature." : "The photo release waiver was sent to your parent/guardian for electronic signature.") : "The waiver was saved, but Cloudflare Email Sending did not accept the message. Check the email address and try again.", ok: Date.now() };
}

export async function signSignatureRequestAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const token = str(fd, "token", 128);
  const request = await getSignatureRequestByToken(token);
  if (!request || request.status !== "pending" || Date.parse(request.expires_at) < Date.now()) return { error: "This signature link is invalid or expired. Ask the student to send a new request." };
  const signature = str(fd, "signature", 160);
  const signatureSvg = str(fd, "signatureSvg", 500_000);
  const technicalSigner = request.signer_role === "teacher" || request.signer_role === "mentor";
  const parentApprovesPhoto = request.purpose === "soa" && request.signer_role === "parent";
  if (!signature || !signatureSvg.startsWith("<svg") || !bool(fd, "consent") || (technicalSigner && !bool(fd, "assurance")) || (parentApprovesPhoto && !bool(fd, "photoReleaseAcknowledged"))) return { error: parentApprovesPhoto ? "Draw your signature, type your full name, confirm the electronic signature, and confirm the photo-release choice." : technicalSigner ? "Draw your signature, type your full name, and confirm both the electronic signature and technical assurance." : "Draw your signature, type your full name, and confirm that you are signing electronically." };
  const photoOptOut = parentApprovesPhoto ? (bool(fd, "photoOptOut") ? 1 : 0) : request.photo_opt_out ? 1 : 0;
  try {
    await saveSignatureArtifact({ registrationId: request.registration_id, chapterSlug: request.chapter_slug, purpose: request.purpose, signerRole: request.signer_role, signatureText: signature, svg: signatureSvg });
  } catch {
    return { error: "The signature could not be securely stored. Please try again." };
  }
  const consentText = technicalSigner
    ? `I agree that this typed name is my electronic signature. Technical assurance confirmed: ${TECHNICAL_ASSURANCE_TEXT}`
    : "I agree that this typed name is my electronic signature.";
  const signed = await run("UPDATE signature_requests SET status = 'signed', signature_text = ?, consent_text = ?, signed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending'", signature, consentText, request.id);
  if (!signed.success) return { error: "This signing link was already completed. Refresh the page to confirm the status." };
  if (request.purpose === "photo_release") {
    await run("UPDATE registrations SET photo_release_parent_signature = ?, photo_release_signed_at = CURRENT_TIMESTAMP, photo_release_opt_out = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", signature, request.photo_opt_out ? 1 : 0, request.registration_id);
  } else if (request.signer_role === "parent") {
    await run("UPDATE registrations SET soa_parent_signature = ?, photo_release_parent_name = ?, photo_release_parent_email = ?, photo_release_parent_signature = ?, photo_release_signed_at = CURRENT_TIMESTAMP, photo_release_opt_out = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", signature, request.signer_name, request.signer_email, signature, photoOptOut, request.registration_id);
  } else if (request.signer_role === "teacher") {
    await run("UPDATE registrations SET soa_teacher_signature = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", signature, request.registration_id);
  } else {
    await run("UPDATE registrations SET soa_mentor_signature = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", signature, request.registration_id);
  }
  const pending = await first<{ n: number }>("SELECT COUNT(*) AS n FROM signature_requests WHERE registration_id = ? AND purpose = 'soa' AND status = 'pending'", request.registration_id);
  if (request.purpose === "soa" && !pending?.n) await run("UPDATE registrations SET soa_completed_at = CURRENT_TIMESTAMP WHERE id = ?", request.registration_id);
  const student = await first<{ email: string; first_name: string }>("SELECT u.email, u.first_name FROM users u JOIN registrations r ON r.user_id = u.id WHERE r.id = ?", request.registration_id);
  if (student && request.purpose === "soa") await sendEmail(soaProgressEmail(student.email, student.first_name, request.chapter_slug, !pending?.n, request.signer_role, `${await appUrl()}/dashboard/${request.chapter_slug}`));
  await audit(null, request.chapter_slug, "signature.signed", request.registration_id, `${request.purpose}:${request.signer_role}`);
  redirect(`/sign/${encodeURIComponent(token)}?complete=1`);
}
