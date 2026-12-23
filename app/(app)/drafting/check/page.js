import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import { Head } from "@/components/library/ui";
import DocumentReview from "@/components/draftCheck/DocumentReview";

export const metadata = { title: "Document Review · LEXIFYI" };

export default function DocumentReviewPage() {
  return (
    <AppShell>
      <Topbar />
      <div className="lx-page">
        <Head title="Document Review" sub="Finds missing clauses, risky wording and every dated event." />
        <Suspense fallback={<div className="cl-wait">Loading…</div>}><DocumentReview /></Suspense>
      </div>
    </AppShell>
  );
}
