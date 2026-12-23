import { redirect } from "next/navigation";
import { withParams } from "@/components/library/ui";

// The judgments list is now the Case Law page; old links keep their search.
export default async function JudgmentsIndex({ searchParams }) {
  const { q, section, act } = await searchParams;
  redirect(withParams("/library/case-law", { q, section, act }));
}
