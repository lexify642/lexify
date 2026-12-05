import { redirect } from "next/navigation";

// Removed — judgments list (individual judgments stay reachable from Case Intelligence).
export default function Page() {
  redirect("/library");
}
