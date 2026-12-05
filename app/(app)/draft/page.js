import { redirect } from "next/navigation";

// Removed — Draft Editor — merged into the Drafting Engine (Word editor mode).
export default function Page() {
  redirect("/drafting?mode=word");
}
