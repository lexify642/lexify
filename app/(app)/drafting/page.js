import AppShell from "@/components/layout/AppShell";
import DraftingEngine from "@/components/drafting/DraftingEngine";

export const metadata = { title: "Drafting Engine · LEXIFYI" };

export default async function DraftingPage({ searchParams }) {
  const sp = await searchParams;
  return (
    <AppShell>
      <DraftingEngine startId={sp?.id || null} />
    </AppShell>
  );
}
