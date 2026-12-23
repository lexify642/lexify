import { Suspense } from "react";
import { Head } from "@/components/library/ui";
import AskWorkspace from "@/components/research/AskWorkspace";

export const metadata = { title: "Ask · Legal Research · LEXIFYI" };

export default function AskPage() {
  return (
    <>
      <Head title="Ask" sub="Answers drawn only from bare Acts and Supreme Court headnotes, with every source shown." />
      <Suspense fallback={<div className="cl-wait">Loading…</div>}><AskWorkspace /></Suspense>
    </>
  );
}
