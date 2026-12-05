import { redirect } from "next/navigation";

// Old Template Bank detail — now part of Template Bank (/legal-drafts).
export default async function Page({ params }) {
  const { id } = await params;
  redirect(`/legal-drafts/template/${encodeURIComponent(id)}`);
}
