import "server-only";
import { headers } from "next/headers";
import { env } from "@/lib/db";

/**
 * Base URL for links in emails. Uses APP_URL so a spoofed Host header can't
 * redirect reset links elsewhere; local dev hosts are allowed through so links
 * work on localhost.
 */
export async function appUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("host") ?? "";
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return `http://${host}`;
  return (env().APP_URL || "https://njsrs.org").replace(/\/$/, "");
}

export type Message = { to: string | string[]; subject: string; text: string; html?: string; replyTo?: string; from?: { email: string; name: string } };

/** Sends via the Cloudflare Email binding; logs the message if that fails or isn't configured. */
export async function sendEmail(msg: Message): Promise<boolean> {
  const e = env();
  const html = msg.html ?? layout(msg.subject, textToHtml(msg.text));
  try {
    if (!e.EMAIL) throw new Error("EMAIL binding not configured");
    await e.EMAIL.send({
      from: msg.from || { email: e.EMAIL_FROM_REGISTRATION || e.EMAIL_FROM || "registration@njsrs.org", name: e.EMAIL_FROM_NAME || "NJSRS Registration" },
      to: msg.to,
      replyTo: msg.replyTo || "contact@njsrs.org",
      subject: msg.subject,
      text: msg.text,
      html,
    });
    return true;
  } catch (err) {
    console.warn(
      `[email] not sent (${err instanceof Error ? err.message : String(err)}). ` +
        `To: ${msg.to} | Subject: ${msg.subject}\n${msg.text}`
    );
    return false;
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function textToHtml(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((p) => {
      const escaped = escapeHtml(p).replace(/\n/g, "<br>");
      // Turn bare URLs into links.
      return `<p style="margin:0 0 16px">${escaped.replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1" style="color:#21388b">$1</a>'
      )}</p>`;
    })
    .join("");
}

function layout(title: string, body: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f5f8;font-family:Arial,Helvetica,sans-serif;color:#12151c">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-top:6px solid #21388b">
<tr><td style="padding:28px 32px">
<p style="margin:0 0 4px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#21388b">NJSRS</p>
<h1 style="margin:0 0 20px;font-size:22px">${escapeHtml(title)}</h1>
<div style="font-size:15px;line-height:1.6">${body}</div>
</td></tr></table>
<p style="font-size:12px;color:#2b3038">New Jersey Science Research Symposium · njsrs.org</p>
</td></tr></table></body></html>`;
}

export function verificationEmail(to: string, code: string, replyTo?: string): Message {
  return {
    to,
    replyTo,
    subject: `Your NJSRS verification code: ${code}`,
    text: `Your NJSRS verification code is ${code}.\n\nEnter it on the verification page to finish setting up your account. The code expires in 30 minutes.\n\nIf you didn't create an NJSRS account, you can ignore this email.`,
  };
}

export function resetEmail(to: string, link: string): Message {
  return {
    to,
    subject: "Reset your NJSRS password",
    text: `Someone (hopefully you) asked to reset the password for your NJSRS account.\n\nSet a new password here (the link expires in 1 hour):\n${link}\n\nIf you didn't ask for this, you can ignore this email; your password won't change.`,
  };
}

export function partnerInviteEmail(
  to: string,
  partnerName: string,
  chapterName: string,
  projectTitle: string,
  link: string,
  replyTo?: string
): Message {
  return {
    to,
    replyTo,
    subject: `${partnerName} added you to a ${chapterName} team project`,
    text: `${partnerName} registered your team project "${projectTitle}" for ${chapterName} and listed you as their team partner.\n\nSet a password to access your NJSRS dashboard (the link expires in 7 days):\n${link}\n\nIf this wasn't expected, contact NJSRS or reply to ${partnerName}.`,
  };
}

export function accountInviteEmail(to: string, inviter: string, what: string, link: string, replyTo?: string): Message {
  return {
    to,
    replyTo,
    subject: "You've been given an NJSRS account",
    text: `${inviter} set up an NJSRS account for you (${what}).\n\nSet your password here (the link expires in 7 days):\n${link}\n\nThen log in at the same site with this email address.`,
  };
}

export function statusEmail(
  to: string,
  firstName: string,
  roleLabel: string,
  chapterName: string,
  status: "approved" | "rejected",
  dashboardUrl: string,
  replyTo?: string
): Message {
  const approved = status === "approved";
  return {
    to,
    replyTo,
    subject: approved
      ? `Your ${chapterName} ${roleLabel} registration is approved`
      : `Update on your ${chapterName} ${roleLabel} registration`,
    text: approved
      ? `Hi ${firstName},\n\nYour ${roleLabel.toLowerCase()} registration for ${chapterName} has been approved.\n\nSee next steps on your dashboard:\n${dashboardUrl}`
      : `Hi ${firstName},\n\nYour ${roleLabel.toLowerCase()} registration for ${chapterName} was not approved. If you think this is a mistake, please contact the NJSRS team.\n\nDashboard:\n${dashboardUrl}`,
  };
}

export function schoolSelectionEmail(to: string, firstName: string, chapterName: string, selected: boolean, dashboardUrl: string, replyTo?: string): Message {
  return {
    to,
    replyTo,
    subject: `${chapterName} school project selection update`,
    text: selected
      ? `Hi ${firstName},\n\nYour SRA selected your project for your school's NJSRS project list. Review your portal checklist and deadlines here:\n${dashboardUrl}`
      : `Hi ${firstName},\n\nYour SRA did not select your project for your school's NJSRS project list. Contact your SRA if you have questions.\n\nDashboard:\n${dashboardUrl}`,
  };
}

export function projectRemovedEmail(to: string, firstName: string, chapterName: string, dashboardUrl: string, replyTo?: string): Message {
  return {
    to,
    replyTo,
    subject: `Update on your ${chapterName} registration`,
    text: `Hi ${firstName},\n\nYour project or registration was removed from ${chapterName}. This may happen when a school exceeds its project limit, required paperwork is missing, or payment was not received by the deadline.\n\nReview your dashboard or contact the NJSRS team if you have questions:\n${dashboardUrl}`,
  };
}

export function paymentReminderEmail(to: string, firstName: string, chapterName: string, dueDate: string, dashboardUrl: string, replyTo?: string): Message {
  return {
    to,
    replyTo,
    subject: `${chapterName} payment reminder`,
    text: `Hi ${firstName},\n\nOur records show that your ${chapterName} entry fee has not been marked received. Payment is due by ${dueDate}. Unpaid registrations may be removed after the deadline.\n\nCheck your dashboard or contact your SRA:\n${dashboardUrl}`,
  };
}

export function schoolPaymentReminderEmail(to: string, firstName: string, schoolName: string, studentCount: number, dueDate: string, dashboardUrl: string, replyTo?: string): Message {
  return {
    to,
    replyTo,
    subject: `Payment reminder for ${schoolName} · NJSRS`,
    text: `Hi ${firstName},\n\n${schoolName} currently has ${studentCount} active NJSRS student registration${studentCount === 1 ? "" : "s"}. Please collect and submit the school payment by ${dueDate}. If a student does not pay, remove that student before the deadline.\n\nReview your school dashboard:\n${dashboardUrl}`,
  };
}

export function newStudentForSraEmail(
  to: string,
  sraFirstName: string,
  studentNames: string,
  chapterName: string,
  dashboardUrl: string,
  replyTo?: string
): Message {
  return {
    to,
    replyTo,
    subject: `New ${chapterName} student registration`,
    text: `Hi ${sraFirstName},\n\n${studentNames} just registered for ${chapterName} from your school. Review the registration, project limit, SOA completion, and payment status on your SRA dashboard:\n${dashboardUrl}`,
  };
}

export function studentRegistrationStartedEmail(to: string, firstName: string, chapterName: string, dashboardUrl: string, replyTo?: string): Message {
  return {
    to,
    replyTo,
    subject: `${chapterName} student registration started`,
    text: `Hi ${firstName},\n\nYour student registration for ${chapterName} was received and is currently provisional. Your SRA must select the project for your school's list, and your portal will guide you through the SOA, required documents, and adult signatures.\n\nStart here:\n${dashboardUrl}\n\nRegistration is not a guaranteed place at the fair; preliminary judging determines fair participants.`,
  };
}

export function soaProgressEmail(to: string, firstName: string, chapterName: string, completed: boolean, signedRole: string, dashboardUrl: string, replyTo?: string): Message {
  return {
    to,
    replyTo,
    subject: `${chapterName} SOA ${completed ? "completed" : "signature update"}`,
    text: completed
      ? `Hi ${firstName},\n\nAll required electronic signatures for your Statement of Outside Assistance (SOA) have been recorded for ${chapterName}. Review the completed status and remaining requirements on your dashboard:\n${dashboardUrl}`
      : `Hi ${firstName},\n\nYour ${signedRole} has completed their electronic SOA signature for ${chapterName}. The remaining signatures and requirements are shown on your dashboard:\n${dashboardUrl}`,
  };
}

export function documentReviewEmail(
  to: string,
  firstName: string,
  chapterName: string,
  documentName: string,
  status: string,
  feedback: string,
  dashboardUrl: string,
  replyTo?: string
): Message {
  const returned = status === "needs_revision" || status === "rejected";
  return {
    to,
    replyTo,
    subject: `${chapterName} document review: ${returned ? "changes requested" : status.replace("_", " ")}`,
    text: `Hi ${firstName},\n\nYour ${documentName} for ${chapterName} was marked ${status.replace("_", " ")}.${feedback ? `\n\nAdmin feedback:\n${feedback}` : ""}\n\nReview the status and next steps on your dashboard:\n${dashboardUrl}`,
  };
}

export function fairSelectionEmail(to: string, firstName: string, chapterName: string, selected: boolean, dashboardUrl: string, replyTo?: string): Message {
  return { to, replyTo, subject: `${chapterName} fair participant update`, text: `Hi ${firstName},\n\nYour project has ${selected ? "been selected for" : "not been selected for"} the ${chapterName} fair. ${selected ? "Please review your finalist document checklist and next steps on your dashboard." : "Thank you for participating in the preliminary review."}\n\nDashboard:\n${dashboardUrl}` };
}

export function missingDocumentEmail(to: string, firstName: string, chapterName: string, documents: string, dueDate: string, dashboardUrl: string, replyTo?: string): Message {
  return { to, replyTo, subject: `${chapterName} document reminder`, text: `Hi ${firstName},\n\nThe following required item${documents.includes(",") ? "s are" : " is"} still missing: ${documents}. Please submit it by ${dueDate}.\n\nReview your dashboard:\n${dashboardUrl}` };
}

export function signatureRequestEmail(to: string, signerName: string, studentName: string, chapterName: string, purpose: "soa" | "photo_release", link: string, replyTo?: string, photoOptOut = false): Message {
  const isPhoto = purpose === "photo_release";
  return {
    to,
    replyTo,
    subject: isPhoto ? `${chapterName} photo release waiver (opt-out) signature` : `${chapterName} electronic SOA signature`,
    text: `Hi ${signerName},\n\n${studentName} asked you to approve their ${isPhoto ? `Photo and Media Release${photoOptOut ? " opt-out request" : ""}` : "Statement of Outside Assistance (SOA)"} for ${chapterName}. Review the information and sign electronically here:\n${link}\n\nThis secure link expires in 7 days. If you did not expect this request, contact the NJSRS team.`,
  };
}
