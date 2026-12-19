import { redirect } from "next/navigation";

/** Backwards-compatible student registration link used by older event materials. */
export default function StudentRegistrationRedirect() {
  redirect("/register/student");
}
