"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { FEATURE_GROUPS, ADMIN_ITEM } from "@/components/layout/navItems";

// The Dashboard's launcher: one card per feature, grouped. Replaces the old sidebar.
export default function FeatureCards({ isAdmin }) {
  return (
    <section className="fc-wrap" aria-label="All features">
      {FEATURE_GROUPS.map((g) => (
        <div key={g.key} className="fc-group">
          <div className="fc-group-head"><span className="fc-dot" style={{ background: g.tint }} />{g.label}</div>
          <div className="fc-grid">
            {g.items.map((i) => (
              <Link key={i.key} href={i.href} className="fc-card" style={{ "--tint": g.tint }}>
                <span className="fc-ic"><i.icon size={19} strokeWidth={1.9} /></span>
                <span className="fc-body"><b>{i.label}</b><span>{i.desc}</span></span>
                <ArrowUpRight className="fc-go" size={15} />
              </Link>
            ))}
            {g.key === "drafting" && isAdmin && (
              <Link href={ADMIN_ITEM.href} className="fc-card fc-admin" style={{ "--tint": "#0f172a" }}>
                <span className="fc-ic"><ADMIN_ITEM.icon size={19} strokeWidth={1.9} /></span>
                <span className="fc-body"><b>{ADMIN_ITEM.label}</b><span>{ADMIN_ITEM.desc}</span></span>
                <ArrowUpRight className="fc-go" size={15} />
              </Link>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
