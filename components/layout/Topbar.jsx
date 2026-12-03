"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, LogOut } from "lucide-react";
import { MOBILE_PILL_ITEMS, activeKeyForPath } from "./navItems";
import { LOGO_URL } from "@/lib/brand";
import { useCurrentUser, useSignOut } from "@/components/auth/AuthProvider";
import { openCommandPalette } from "@/components/library/CommandPalette";

export default function Topbar({ leftSlot, children }) {
  const pathname = usePathname();
  const activeKey = activeKeyForPath(pathname);
  const currentUser = useCurrentUser();
  const signOut = useSignOut();
  const initials = (currentUser?.name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <>
      <header className="topbar">
        <Link className="topbar-brand" href="/">
          <img className="brand-logo" src={LOGO_URL} alt="LEXIFYI" />
          <span>LEXIFYI</span>
        </Link>
        {leftSlot || (
          <button type="button" className="lx-top-search" onClick={openCommandPalette} aria-label="Search">
            <Search size={15} /> <span>Search Acts, sections, judgments, terms, templates…</span> <span className="lx-kbd">Ctrl K</span>
          </button>
        )}
        <div className="top-actions">
          {children}
          <span className="topbar-user-name" title={currentUser.email}>
            <span className="lx-avatar">{initials}</span> {currentUser.name}
          </span>
          <button type="button" className="btn btn-outline topbar-login-btn" onClick={signOut} title="Log out">
            <LogOut size={15} /> Logout
          </button>
        </div>
      </header>
      <nav className="topbar-pills" aria-label="More">
        {MOBILE_PILL_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.key} href={item.href} className={`topbar-pill${activeKey === item.key ? " active" : ""}`}>
              <span className="topbar-pill-icon"><Icon size={14} /></span>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
