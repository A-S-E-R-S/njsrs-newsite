"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { audit } from "@/lib/db";
import { isEmail, type ActionState, str, text } from "@/lib/form";
import { sendEmail } from "@/lib/email";

const SENDERS = {
  registration: { email: "registration@asers.org", name: "NJSRS Registration" },
  director: { email: "fairdirector@asers.org", name: "NJSRS Fair Director" },
} as const;

export async function sendAdminEmailAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter");
  const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to send NJSRS email." };
  const recipients = Array.from(new Set(text(fd, "recipients", 5000).split(/[\s,;]+/).map((email) => email.trim().toLowerCase()).filter(Boolean)));
  const subject = str(fd, "subject", 200);
  const body = text(fd, "body", 10000);
  const sender = SENDERS[str(fd, "sender") as keyof typeof SENDERS];
  if (!recipients.length) return { error: "Enter at least one recipient email address." };
  if (recipients.length > 50) return { error: "Send to no more than 50 recipients at a time." };
  if (recipients.some((email) => !isEmail(email))) return { error: "One or more recipient email addresses are invalid." };
  if (!subject) return { error: "Enter a subject." };
  if (!body) return { error: "Enter a message." };
  if (!sender) return { error: "Choose an approved sender address." };
  const result = await sendEmail({ to: recipients, from: sender, subject, text: body });
  await audit(ctx.user.id, chapter, "admin.email.send", null, JSON.stringify({ sender: sender.email, recipients: recipients.length, subject }));
  revalidatePath(`/admin/${chapter}/email`);
  return result ? { message: `Email sent to ${recipients.length} recipient${recipients.length === 1 ? "" : "s"} from ${sender.email}.` } : { error: "The message could not be sent. Check the email binding and sender-domain setup." };
}
