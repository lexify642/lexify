"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RESEARCH_TABS, researchTabForPath } from "@/components/layout/navItems";

// Legal Research is one feature with four tabs: search everything, Case Intelligence,
// Bare Acts and the offence elements. Shown on top of each of those pages.
export default function ResearchTabs() {
  const pathname = usePathname();
  const current = researchTabForPath(pathname);
  if (!current) return null;
  return (
    <div className="rt-wrap">
      <div className="rt-title">
        <span className="rt-eyebrow">Legal Research</span>
      </div>
      <nav className="rt-tabs" aria-label="Legal Research">
        {RESEARCH_TABS.map((t) => (
          <Link key={t.key} href={t.href} className={`rt-tab${current === t.key ? " on" : ""}`} aria-current={current === t.key ? "page" : undefined}>
            <t.icon size={15} /> {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
