import { redirect } from "next/navigation";

/** Biura zakłada administrator platformy, więc zamiast rejestracji jest formularz kontaktowy */
export default function SignupPage() {
  redirect("/kontakt");
}
