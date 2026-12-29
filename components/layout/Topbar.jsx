"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Menu, ChevronRight } from "lucide-react";
import { featureForPath } from "./navItems";
import { openCommandPalette } from "@/components/library/CommandPalette";
import { openSidebar } from "./Sidebar";
import NotificationBell from "./NotificationBell";

// A light bar above each page: the menu button (phones), where you are, search, and any page actions.
export default function Topbar({ leftSlot, children }) {
  const pathname = usePathname();
  const feature = featureForPath(pathname);
  const onDashboard = pathname === "/";

  return (
    <header className="topbar lx-topbar">
      <button type="button" className="lx-menu" onClick={openSidebar} aria-label="Open menu"><Menu size={19} /></button>
      {!onDashboard && (
        <nav className="lx-crumb" aria-label="Breadcrumb">
          <Link href="/">Dashboard</Link>
          {feature && <><ChevronRight size={14} /><span>{feature.label}</span></>}
        </nav>
      )}
      <div className="lx-top-mid">
        {leftSlot || (
          <button type="button" className="lx-top-search" onClick={openCommandPalette} aria-label="Search">
            <Search size={15} /> <span>Search Acts, sections, terms, templates…</span> <span className="lx-kbd">Ctrl K</span>
          </button>
        )}
      </div>
      <div className="top-actions">{children}<NotificationBell /></div>
    </header>
  );
}
