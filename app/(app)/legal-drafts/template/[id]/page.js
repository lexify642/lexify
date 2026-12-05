import Link from "next/link";
import { notFound } from "next/navigation";
import { PenLine, ArrowLeft, FileDown } from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import { db } from "@/lib/library/db";
import { loadTemplate } from "@/lib/templateBank";
import { TemplateBody, editHref } from "@/components/legal-drafts/templateBody";

export const metadata = { title: "Template · LEXIFYI" };

export default async function TemplatePage({ params }) {
  const { id } = await params;
  const t = await loadTemplate(await db(), decodeURIComponent(id));
  if (!t) notFound();
  return (
    <AppShell>
      <Topbar />
      <div className="page">
        <div className="heading-row">
          <div>
            <p className="eyebrow">TEMPLATE BANK · {t.docType}</p>
            <h1 className="page-title">{t.name}</h1>
            <p className="page-subtitle">{[t.language, t.law_area, `${t.clauses.length} clauses`, t.template_id].filter(Boolean).join(" · ")}</p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Link className="btn btn-outline" href={`/legal-drafts/type/${encodeURIComponent(t.docType)}?language=${String(t.language || "English").toLowerCase()}`}><ArrowLeft size={15} /> {t.docType}</Link>
            {t.fileUrl && <a className="btn btn-outline" href={t.fileUrl}><FileDown size={15} /> Word file</a>}
            <Link className="btn" href={editHref(t.template_id)}><PenLine size={15} /> Edit template</Link>
          </div>
        </div>
        <section className="card"><TemplateBody template={t} /></section>
      </div>
    </AppShell>
  );
}
