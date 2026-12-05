"use client";

import Link from "next/link";
import { PenLine, FileStack, LandPlot, BookOpenText, BookA, CalendarDays, FileUp, FileText, Scale, Sparkles, ListChecks, FolderKanban } from "lucide-react";

// Suggests a Template Bank search from what the analysis found.
function draftQuery(report) {
  const m = report?.matches?.[0];
  if (!m) return "";
  if (m.kind === "offence") return report?.input?.side === "accused" ? "bail" : "complaint";
  return /cheque|138/i.test(m.name) ? "notice 138" : "legal notice";
}

// One strip of links that carries the matter (and the analysis) into every other feature.
export default function ConnectedTools({ caseNo, report, compact }) {
  const c = caseNo ? `case=${encodeURIComponent(caseNo)}` : "";
  const amp = (u) => (c ? `${u}${u.includes("?") ? "&" : "?"}${c}` : u);
  const first = report?.matches?.[0];
  const sec = first?.provisions?.[0]?.section_id;
  const term = first?.name?.split(/[–(,-]/)[0]?.trim();
  const tools = [
    !report && { href: amp("/intelligence"), icon: Sparkles, label: "Case Intelligence" },
    { href: amp("/drafting?mode=guided"), icon: PenLine, label: "Drafting Engine" },
    { href: `/legal-drafts${draftQuery(report) ? `?q=${encodeURIComponent(draftQuery(report))}` : ""}`, icon: FileStack, label: draftQuery(report) ? `Templates: ${draftQuery(report)}` : "Template Bank" },
    { href: amp("/title-search"), icon: LandPlot, label: "Title Search" },
    { href: sec ? `/library/sections/${encodeURIComponent(sec)}` : "/library/acts", icon: BookOpenText, label: sec ? `Bare Act: ${first.provisions[0].act} s. ${first.provisions[0].section}` : "Bare Acts" },
    { href: term ? `/library/dictionary?q=${encodeURIComponent(term)}` : "/library/dictionary", icon: BookA, label: "Law Dictionary" },
    { href: amp("/library/fees"), icon: Scale, label: "Court Fee & Limitation" },
    { href: "/calendar", icon: CalendarDays, label: "Calendar" },
    { href: caseNo ? `/cases/${encodeURIComponent(caseNo)}/efiling` : "/efiling", icon: FileUp, label: "E-Filing" },
    { href: "/documents", icon: FileText, label: "Documents" },
    { href: "/tasks", icon: ListChecks, label: "Tasks" },
    caseNo && { href: `/cases/${encodeURIComponent(caseNo)}`, icon: FolderKanban, label: "Matter briefcase" },
  ].filter(Boolean);
  return (
    <nav className={`lx-links${compact ? " compact" : ""}`} aria-label="Connected tools">
      <span className="lab">Continue in</span>
      {tools.map((t) => (
        <Link key={t.label} href={t.href} className="lx-link-chip"><t.icon size={13} /> {t.label}</Link>
      ))}
    </nav>
  );
}
