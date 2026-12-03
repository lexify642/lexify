"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { NAV_SECTIONS, activeKeyForPath } from "./navItems";
import { LOGO_URL } from "@/lib/brand";
import { openCommandPalette } from "@/components/library/CommandPalette";

// Desktop/tablet only — hidden on mobile (BottomNav + Topbar pills instead).
export default function Sidebar() {
  const pathname = usePathname();
  const activeKey = activeKeyForPath(pathname);

  return (
    <aside className="sidebar">
      <Link className="brand" href="/">
        <img className="brand-logo" src={LOGO_URL} alt="LEXIFYI" />
        <span>LEXIFYI</span>
      </Link>
      <button type="button" className="lx-side-search" onClick={openCommandPalette}>
        <Search size={15} /> Search law, cases, drafts… <kbd>Ctrl K</kbd>
      </button>
      <div className="sidebar-scroll">
        {NAV_SECTIONS.map((section) => (
          <div key={section.key}>
            <div className="nav-label">{section.label.toUpperCase()}</div>
            <ul className="nav-list">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.key}>
                    <Link className={item.key === activeKey ? "active" : ""} href={item.href}>
                      <span className="nav-icon"><Icon size={16} strokeWidth={1.9} aria-hidden="true" /></span>
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="sidebar-foot">Lexifyi · legal workspace for Indian advocates</div>
    </aside>
  );
}
