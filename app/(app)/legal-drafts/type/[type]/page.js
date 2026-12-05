import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import TemplateTypeWorkspace from "@/components/legal-drafts/TemplateTypeWorkspace";

export const metadata = { title: "Template Bank · LEXIFYI" };

export default async function TemplateTypePage({ params }) {
  const { type } = await params;
  const t = decodeURIComponent(type);
  return (
    <AppShell>
      <Topbar />
      <Suspense fallback={<div className="page">Loading…</div>}>
        <TemplateTypeWorkspace type={t === "all" ? "" : t} />
      </Suspense>
    </AppShell>
  );
}
