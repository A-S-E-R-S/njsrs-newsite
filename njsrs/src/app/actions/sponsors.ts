"use server";

import { revalidatePath } from "next/cache";
import { adminForChapter } from "@/lib/admin";
import { appUrl, sendEmail } from "@/lib/email";
import { first, newId, run } from "@/lib/db";
import { getChapter } from "@/lib/chapters";
import { type ActionState, isEmail, str, text } from "@/lib/form";

export async function submitSponsorInquiryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  if (str(fd, "website", 200)) return { message: "Thanks — your inquiry was received." };
  const chapter = str(fd, "chapter");
  const name = str(fd, "name", 100); const email = str(fd, "email", 254).toLowerCase(); const message = text(fd, "message", 3000);
  if (!name || !isEmail(email) || !message) return { error: "Please provide your name, a valid email, and a message." };
  const id = newId();
  await run("INSERT INTO sponsor_inquiries (id, chapter_slug, name, email, organization, amount, support, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, chapter, name, email, str(fd, "organization", 150), str(fd, "amount", 80), str(fd, "support", 100), message);
  const event = await getChapter(chapter);
  await sendEmail({
    to: "fairdirector@asers.org",
    from: { email: "fairdirector@asers.org", name: "NJSRS Fair Director" },
    replyTo: email,
    subject: `New sponsor inquiry from ${name}`,
    text: `A new sponsor inquiry was submitted for ${event?.shortName ?? "NJSRS"}.\n\nName: ${name}\nEmail: ${email}\nOrganization: ${str(fd, "organization", 150) || "—"}\nAmount/level: ${str(fd, "amount", 80) || "—"}\nSupport area: ${str(fd, "support", 100) || "—"}\n\n${message}\n\nReview it in the admin panel: ${await appUrl()}/admin/${chapter}/sponsor-inquiries`,
  });
  revalidatePath(`/admin/${chapter}/sponsor-inquiries`);
  return { message: "Thanks — your sponsorship inquiry was sent. We’ll follow up by email." };
}

export async function updateSponsorInquiryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const chapter = str(fd, "chapter"); const ctx = chapter ? await adminForChapter(chapter) : null;
  if (!ctx) return { error: "You don't have permission to manage sponsor inquiries." };
  const status = str(fd, "status"); if (!["new", "contacted", "closed"].includes(status)) return { error: "Choose a valid inquiry status." };
  const result = await run("UPDATE sponsor_inquiries SET status = ?, admin_notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND chapter_slug = ?", status, text(fd, "adminNotes", 2000), str(fd, "id"), chapter);
  if (!result.meta.changes) return { error: "Inquiry not found." };
  revalidatePath(`/admin/${chapter}/sponsor-inquiries`);
  return { message: "Inquiry updated." };
}
